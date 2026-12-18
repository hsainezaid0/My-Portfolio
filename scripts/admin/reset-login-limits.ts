// Clears the login attempt counters, if you locked yourself out after too many
// wrong passwords. Stop the server first (the local database allows one process).
//   npm run admin:unlock
import { existsSync } from 'node:fs';
import { DatabaseBusyError, getDb } from '../../api/_lib/db.ts';
import { sql } from '../../api/_lib/sql.ts';

const env = new URL('../../.env', import.meta.url);
if (existsSync(env)) process.loadEnvFile(env);

let db;
try {
    db = await getDb();
} catch (error: unknown) {
    if (error instanceof DatabaseBusyError) {
        console.error(error.message);
        process.exit(1);
    }
    throw error;
}
const rows = await db.query(sql`delete from rate_limits where key like ${'login%'} returning key`);
console.log(`Cleared ${rows.length} login counter(s).`);
process.exit(0);
