// Database access for the API.
// - Online: DATABASE_URL points to a Postgres database (for example Neon).
// - On this computer: no DATABASE_URL, so an embedded Postgres (PGlite) keeps its
//   files in .data/pglite at the project root. Same SQL in both cases.
// Queries are only accepted as `Query` objects from the `sql` tag (see sql.ts), so
// every value is sent as a parameter: no string is ever pasted into SQL.
import { closeSync, openSync, readFileSync, unlinkSync, writeSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { trustedStatic, sql, type Query } from './sql.ts';
import { seedSchema } from './schemas.ts';

// PGLITE_DIR lets the tests run a separate, throw-away database.
const LOCAL_DIR = process.env.PGLITE_DIR || fileURLToPath(new URL('../../.data/pglite', import.meta.url));
const LOCK_FILE = `${LOCAL_DIR}.lock`;

export class DatabaseBusyError extends Error {}

function processAlive(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    } catch (error: unknown) {
        // EPERM: the process exists but belongs to someone else.
        return typeof error === 'object' && error !== null && 'code' in error && error.code === 'EPERM';
    }
}

/**
 * The local database is a folder that only one program may open at a time: two at
 * once can damage it. The first program to open it writes its process id in
 * .data/pglite.lock (created atomically); any other one stops with a clear message.
 * A lock left by a program that has since ended is ignored and replaced.
 */
function lockLocalDatabase(): void {
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const fd = openSync(LOCK_FILE, 'wx');
            writeSync(fd, String(process.pid));
            closeSync(fd);
            const release = () => {
                try {
                    if (readFileSync(LOCK_FILE, 'utf8').trim() === String(process.pid)) unlinkSync(LOCK_FILE);
                } catch {
                    // already gone
                }
            };
            process.once('exit', release);
            for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
                process.once(signal, () => {
                    release();
                    process.exit(130);
                });
            }
            return;
        } catch (error: unknown) {
            if (!(typeof error === 'object' && error !== null && 'code' in error && error.code === 'EEXIST')) throw error;
            const owner = Number(readFileSync(LOCK_FILE, 'utf8').trim());
            if (owner === process.pid) return;
            if (Number.isInteger(owner) && owner > 0 && processAlive(owner)) {
                throw new DatabaseBusyError(
                    `The local database is in use by another program (process ${owner}), most likely the running server. ` +
                    'Stop the server first (Ctrl+C where "npm run dev" runs), then try again.');
            }
            unlinkSync(LOCK_FILE); // left by a program that has ended
        }
    }
}

const SCHEMA = [
    trustedStatic(`create table if not exists messages (
        id serial primary key,
        name text not null,
        email text not null,
        message text not null,
        kind text not null default 'contact',
        locale text not null default 'en',
        created_at timestamptz not null default now(),
        read_at timestamptz
    )`),
    trustedStatic(`create table if not exists projects (
        id serial primary key,
        slug text not null unique,
        category text not null,
        status text not null,
        featured boolean not null default false,
        published boolean not null default true,
        sort_order integer not null default 0,
        cover text not null default '',
        stack jsonb not null default '[]',
        links jsonb not null default '[]',
        text jsonb not null,
        updated_at timestamptz not null default now()
    )`),
    trustedStatic(`create table if not exists rate_limits (
        key text primary key,
        count integer not null,
        reset_at timestamptz not null
    )`),
    trustedStatic(`create table if not exists assistant_questions (
        id serial primary key,
        question text not null,
        locale text not null,
        answered boolean not null,
        input_tokens integer not null default 0,
        output_tokens integer not null default 0,
        created_at timestamptz not null default now()
    )`),
    // Admin sessions: only a SHA-256 hash of each session token is stored, so a copy
    // of the database cannot be used to sign in.
    // Small owner settings, such as the last two-step code used (replay protection).
    trustedStatic(`create table if not exists admin_state (
        key text primary key,
        value bigint not null
    )`),
    trustedStatic(`create table if not exists admin_sessions (
        token_hash text primary key,
        created_at timestamptz not null default now(),
        expires_at timestamptz not null
    )`),
    // Fingerprint of the credentials each session was opened with (see auth.ts).
    // Sessions from before this column existed have '' and simply need a new sign-in.
    trustedStatic(`alter table admin_sessions add column if not exists credential text not null default ''`),
    // Last time the session was used: unused for 30 minutes, it stops working.
    trustedStatic(`alter table admin_sessions add column if not exists last_seen timestamptz not null default now()`)
];

export type Db = {
    query<Row>(query: Query): Promise<Row[]>;
};

async function connect(): Promise<Db> {
    const url = process.env.DATABASE_URL;
    if (url) {
        const { neon } = await import('@neondatabase/serverless');
        const client = neon(url);
        return {
            query: async <Row>(query: Query) => (await client.query(query.text, [...query.values])) as Row[]
        };
    }
    const { PGlite } = await import('@electric-sql/pglite');
    await mkdir(LOCAL_DIR, { recursive: true });
    lockLocalDatabase();
    const lite = new PGlite(LOCAL_DIR);
    return {
        query: async <Row>(query: Query) => (await lite.query<Row>(query.text, [...query.values])).rows
    };
}

async function seed(db: Db): Promise<void> {
    const [row] = await db.query<{ count: number }>(sql`select count(*)::int as count from projects`);
    if ((row?.count ?? 0) > 0) return;
    const file = new URL('./projects-seed.json', import.meta.url);
    const projects = seedSchema.parse(JSON.parse(await readFile(file, 'utf8')));
    for (const [index, project] of projects.entries()) {
        await db.query(sql`
            insert into projects (slug, category, status, featured, published, sort_order, cover, stack, links, text)
            values (${project.slug}, ${project.category}, ${project.status}, ${project.featured}, true, ${(index + 1) * 10},
                    ${project.cover}, ${JSON.stringify(project.stack)}, ${JSON.stringify(project.links)}, ${JSON.stringify(project.text)})
            on conflict (slug) do nothing`);
    }
}

let ready: Promise<Db> | undefined;

/** The ready database: tables created on first use, projects seeded once. */
export function getDb(): Promise<Db> {
    ready ??= (async () => {
        const db = await connect();
        for (const statement of SCHEMA) await db.query(statement);
        await seed(db);
        return db;
    })().catch((error: unknown) => {
        ready = undefined;
        throw error;
    });
    return ready;
}
