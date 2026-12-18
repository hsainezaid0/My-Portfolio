// Single-owner admin login.
//
// Password
// - Never stored: ADMIN_PASSWORD_HASH holds a scrypt hash (see password.ts; set it with
//   npm run admin:password).
// - Compared in constant time; scrypt also runs when the setting is missing or the
//   password is malformed, so response time does not reveal anything.
//
// Online (on Vercel), the admin only switches on when it is fully protected: a valid
// password hash, two-step sign-in, and a SESSION_SECRET of at least 32 characters.
// Anything missing and the dashboard stays closed (503) instead of running half-protected.
//
// Brute force
// - 5 attempts per 15 minutes per visitor, counted before the password is checked
//   (scrypt is slow on purpose; this also stops anyone from overloading the server).
// - 50 wrong passwords per hour for the whole site, whoever sends them: a slow
//   attack spread over many addresses still stops long before it could guess.
//
// Two-step sign-in (when ADMIN_TOTP_SECRET is set, see npm run admin:2fa)
// - After the password, a 6-digit code from an authenticator app is required.
// - A wrong password and a wrong code get the same answer, so an attacker cannot
//   tell which one failed. Each code works once: a code that was already used is
//   refused, even inside its 30 seconds.
//
// Sessions
// - A random 256-bit token in a __Host- cookie that is HttpOnly, Secure and
//   SameSite=Strict (on this computer too). JavaScript cannot read it, it never travels
//   over plain http online, and other sites can neither send, set nor replace it.
// - Only its SHA-256 hash is stored. It ends after 8 hours, or after 30 minutes without use. Signing out deletes
//   it, so a copied cookie stops working at once.
// - Each session is tied to the current credentials: changing the password, the
//   two-step key or SESSION_SECRET signs out every open session immediately.
import { createHash, randomBytes } from 'node:crypto';
import { getDb } from './db.ts';
import { HttpError, readCookie, type Request, type Response } from './http.ts';
import { parseHash, verifyPassword } from './password.ts';
import { hit, peek, tooMany } from './rate-limit.ts';
import { sql } from './sql.ts';
import { base32Decode, codeAt, matchingStep, stepAt } from './totp.ts';

const SESSION_HOURS = 8;
const IDLE_MINUTES = 30;
const ONLINE = Boolean(process.env.VERCEL) || process.env.NODE_ENV === 'production';
// "__Host-" prefix and Secure everywhere, on this computer too: browsers treat
// http://localhost as a secure place, so the cookie works locally while getting the
// same protection as online. The prefix makes the browser refuse the cookie unless it
// is Secure, set for the whole site (Path=/) and tied to this exact host (no Domain),
// so no other site or subdomain can set, replace or read it.
const COOKIE = '__Host-admin_session';
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
export function twoFactorEnabled(): boolean {
    return /^[A-Z2-7]{32,}$/.test(process.env.ADMIN_TOTP_SECRET ?? '');
}

/** What is missing before the admin may switch on (empty when everything is set). */
export function adminProblems(): string[] {
    const problems: string[] = [];
    if (!parseHash(process.env.ADMIN_PASSWORD_HASH ?? '')) problems.push('ADMIN_PASSWORD_HASH is missing or malformed');
    if (ONLINE && !twoFactorEnabled()) problems.push('two-step sign-in is required online (ADMIN_TOTP_SECRET)');
    if (ONLINE && (process.env.SESSION_SECRET ?? '').length < 32) problems.push('SESSION_SECRET must be at least 32 characters online');
    return problems;
}

export function adminConfigured(): boolean {
    return adminProblems().length === 0;
}

/**
 * A fingerprint of the current credentials, stored with each session. When the
 * password, the two-step key or SESSION_SECRET changes, it no longer matches and
 * every existing session stops working.
 */
function credentialFingerprint(): string {
    return createHash('sha256')
        .update(`${process.env.ADMIN_PASSWORD_HASH ?? ''}|${process.env.ADMIN_TOTP_SECRET ?? ''}|${process.env.SESSION_SECRET ?? ''}`)
        .digest('hex');
}

type CodeResult = 'ok' | 'missing' | 'reused' | 'wrong' | `off by ${number} seconds`;

/** Checks the code; it must be right and never used before (each code works once). */
async function checkCode(code: string | undefined): Promise<CodeResult> {
    if (!code) return 'missing';
    const secret = base32Decode(process.env.ADMIN_TOTP_SECRET ?? '');
    const step = matchingStep(secret, code);
    if (step === null) {
        // Only for the local log below: is it a phone clock that is off?
        const now = stepAt(Date.now());
        for (let delta = -20; delta <= 20; delta++) {
            if (codeAt(secret, now + delta) === code) return `off by ${delta * 30} seconds`;
        }
        return 'wrong';
    }
    const db = await getDb();
    // Atomic: only moves forward, so the same (or an older) code is refused.
    const rows = await db.query(sql`
        insert into admin_state (key, value) values ('totp_last_step', ${step})
        on conflict (key) do update set value = excluded.value where admin_state.value < excluded.value
        returning value`);
    return rows.length === 1 ? 'ok' : 'reused';
}

async function passwordMatches(password: string): Promise<boolean> {
    const matches = await verifyPassword(password, process.env.ADMIN_PASSWORD_HASH ?? '');
    return matches && adminConfigured();
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

function setCookie(res: Response, value: string, maxAge: number): void {
    res.setHeader('Set-Cookie', `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}; Priority=High`);
}

/** Checks a login attempt; on success, starts a session. */
export async function login(req: Request, res: Response, password: string, code: string | undefined, visitor: string): Promise<void> {
    if (!adminConfigured()) throw new HttpError(503, 'admin_not_configured');

    const perVisitor = await hit(`login:${visitor}`, 5, 15 * 60);
    if (!perVisitor.allowed) tooMany(res, perVisitor.retryAfter);
    if ((await peek('login-failures:site')) >= 50) tooMany(res, 60 * 60);

    const passwordOk = await passwordMatches(password);
    // The code is only checked (and used up) after a right password.
    const codeResult: CodeResult = !twoFactorEnabled() ? 'ok' : passwordOk ? await checkCode(code) : 'missing';
    if (!passwordOk || codeResult !== 'ok') {
        await hit('login-failures:site', 50, 60 * 60);
        // The visitor only ever sees "wrong password or code". On your own computer,
        // the server's log says which part failed, to help you sign in.
        if (!ONLINE) {
            const reason = !passwordOk ? `the password is wrong (${password.length} characters received)` : `the code is ${codeResult}`;
            console.warn(`[admin] sign-in refused: ${reason}`);
        }
        throw new HttpError(401, twoFactorEnabled() ? 'wrong_credentials' : 'wrong_password');
    }

    const token = randomBytes(32).toString('base64url');
    const db = await getDb();
    await db.query(sql`delete from admin_sessions where expires_at <= now()`);
    await db.query(sql`
        insert into admin_sessions (token_hash, credential, expires_at)
        values (${hashToken(token)}, ${credentialFingerprint()}, now() + make_interval(hours => ${SESSION_HOURS}))`);
    setCookie(res, token, SESSION_HOURS * 60 * 60);
}

function sessionToken(req: Request): string | null {
    const token = readCookie(req, COOKIE);
    return token && TOKEN_PATTERN.test(token) ? token : null;
}

export async function isAdmin(req: Request): Promise<boolean> {
    const token = sessionToken(req);
    if (!token || !adminConfigured()) return false;
    const db = await getDb();
    // Valid only if: not expired (8 hours at most), used in the last 30 minutes, and
    // opened with the current credentials. Each use moves the idle limit forward.
    const rows = await db.query<{ token_hash: string }>(sql`
        update admin_sessions set last_seen = now()
        where token_hash = ${hashToken(token)} and credential = ${credentialFingerprint()}
            and expires_at > now() and last_seen > now() - make_interval(mins => ${IDLE_MINUTES})
        returning token_hash`);
    return rows.length === 1;
}

/** Deletes the session on the server and clears the cookie. */
export async function logout(req: Request, res: Response): Promise<void> {
    const token = sessionToken(req);
    if (token) {
        const db = await getDb();
        await db.query(sql`delete from admin_sessions where token_hash = ${hashToken(token)}`);
    }
    setCookie(res, '', 0);
}

/** Stops the request with 401 unless the owner is signed in. */
export async function requireAdmin(req: Request): Promise<void> {
    if (!adminConfigured()) throw new HttpError(503, 'admin_not_configured');
    if (!(await isAdmin(req))) throw new HttpError(401, 'unauthorized');
}
