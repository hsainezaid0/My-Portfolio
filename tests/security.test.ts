// Attack tests for the admin dashboard and the API. Run against the local server:
//   npm run dev        (in one terminal)
//   npm test           (in another, with ADMIN_TEST_PASSWORD set: see below)
// The brute-force test runs last and locks the login from this computer for
// 15 minutes, exactly as it would for an attacker.
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { base32Decode, codeAt, stepAt } from '../api/_lib/totp.ts';

const BASE = process.env.TEST_BASE_URL ?? 'http://localhost:8650';
const ORIGIN = new URL(BASE).origin;
// The real password is never written in a file: give it for the run only, e.g. in PowerShell
//   $env:ADMIN_TEST_PASSWORD = Read-Host -MaskInput; npm test
const PASSWORD = process.env.ADMIN_TEST_PASSWORD ?? '';
if (!PASSWORD) throw new Error('Set ADMIN_TEST_PASSWORD to the admin password before running the tests.');
// With two-step sign-in on, also give the setup key: ADMIN_TEST_TOTP_SECRET.
const TOTP = process.env.ADMIN_TEST_TOTP_SECRET ? base32Decode(process.env.ADMIN_TEST_TOTP_SECRET) : null;
const currentCode = () => (TOTP ? codeAt(TOTP, stepAt(Date.now())) : undefined);
/** A login body with the password and, when two-step sign-in is on, the current code. */
function credentials(password: string, code = currentCode()): Record<string, string> {
    return code ? { password, code } : { password };
}

type Options = { method?: string; body?: unknown; raw?: string; origin?: string | null; cookie?: string; type?: string };

async function call(path: string, options: Options = {}): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.origin !== null) headers.Origin = options.origin ?? ORIGIN;
    if (options.cookie) headers.Cookie = options.cookie;
    let body: string | undefined;
    if (options.raw !== undefined) body = options.raw;
    else if (options.body !== undefined) body = JSON.stringify(options.body);
    if (body !== undefined) headers['Content-Type'] = options.type ?? 'application/json';
    const init: RequestInit = { method: options.method ?? 'GET', headers, redirect: 'manual' };
    if (body !== undefined) init.body = body;
    return fetch(BASE + path, init);
}

const errorOf = async (response: Response) => ((await response.json()) as { error?: string }).error;

describe('private files are never served', () => {
    for (const path of ['/.env', '/.env.example', '/api/_lib/auth.ts', '/api/_lib/profile.md', '/scripts/dev-server.ts', '/src/admin/admin.ts',
        '/tsconfig.json', '/package.json', '/.data/pglite/PG_VERSION', '/node_modules/zod/package.json',
        '/..%2f.env', '/assets/..%2f..%2f.env', '/%2e%2e/.env', '/assets/%2e%2e/.env', '/.git/config']) {
        test(`GET ${path} -> 404`, async () => {
            const response = await call(path, { origin: null });
            assert.equal(response.status, 404);
            assert.doesNotMatch(await response.text(), /ADMIN_PASSWORD|SESSION_SECRET|GROQ_API_KEY|scrypt:/);
        });
    }
});

describe('security headers', () => {
    test('admin page: strict Content-Security-Policy, no framing, not cached or indexed', async () => {
        const response = await call('/admin.html', { origin: null });
        const csp = response.headers.get('content-security-policy') ?? '';
        assert.match(csp, /script-src 'self'/);
        assert.match(csp, /frame-ancestors 'none'/);
        assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
        assert.equal(response.headers.get('x-frame-options'), 'DENY');
        assert.equal(response.headers.get('cache-control'), 'no-store');
        assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/);
    });
    test('API answers are not cached and not sniffed', async () => {
        const response = await call('/api/admin/session', { origin: null });
        assert.equal(response.headers.get('cache-control'), 'no-store');
        assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    });
});

describe('login page attacks', () => {
    test('SQL injection in the password is just a wrong password', async () => {
        const response = await call('/api/admin/session', { method: 'POST', body: credentials("' OR '1'='1' --") });
        assert.equal(response.status, 401);
        assert.equal(await errorOf(response), TOTP ? 'wrong_credentials' : 'wrong_password');
    });
    test('a password that is not a string is refused before checking', async () => {
        for (const password of [{ $ne: null }, ['a'], 123, null]) {
            const response = await call('/api/admin/session', { method: 'POST', body: { password } });
            assert.equal(response.status, 400);
        }
    });
    test('unknown extra fields are refused', async () => {
        const response = await call('/api/admin/session', { method: 'POST', body: { password: 'x', admin: true } });
        assert.equal(response.status, 400);
    });
    test('cross-site request (other Origin) is refused', async () => {
        const response = await call('/api/admin/session', { method: 'POST', body: { password: 'x' }, origin: 'https://evil.example' });
        assert.equal(response.status, 403);
    });
    test('request without Origin is refused', async () => {
        const response = await call('/api/admin/session', { method: 'POST', body: { password: 'x' }, origin: null });
        assert.equal(response.status, 403);
    });
    test('a plain HTML form post (not JSON) is refused', async () => {
        const response = await call('/api/admin/session', { method: 'POST', raw: 'password=x', type: 'application/x-www-form-urlencoded' });
        assert.equal(response.status, 415);
    });
    test('broken JSON and huge bodies are refused', async () => {
        assert.equal((await call('/api/admin/session', { method: 'POST', raw: '{"password":' })).status, 400);
        assert.equal((await call('/api/admin/session', { method: 'POST', raw: JSON.stringify({ password: 'x'.repeat(300_000) }) })).status, 413);
    });
});

describe('admin data without a valid session', () => {
    const forged = [
        '',
        '__Host-admin_session=' + 'A'.repeat(43),
        "__Host-admin_session=' OR 1=1 --",
        '__Host-admin_session=eyJhbGciOiJub25lIn0.eyJyb2xlIjoiYWRtaW4ifQ.'
    ];
    for (const cookie of forged) {
        for (const path of ['/api/admin/messages', '/api/admin/projects']) {
            test(`GET ${path} with cookie "${cookie.slice(0, 30)}" -> 401`, async () => {
                const response = await call(path, cookie ? { cookie } : {});
                assert.equal(response.status, 401);
            });
        }
    }
    test('deleting without a session -> 401', async () => {
        const response = await call('/api/admin/messages?id=1', { method: 'DELETE' });
        assert.equal(response.status, 401);
    });
});

describe('signed in: injection and validation', () => {
    // One sign-in for the whole group: the login itself only allows 5 tries per 15 minutes.
    let cookie = '';
    let setCookie = '';
    let usedCode: string | undefined;
    before(async () => {
        usedCode = currentCode();
        const response = await call('/api/admin/session', { method: 'POST', body: credentials(PASSWORD, usedCode) });
        assert.equal(response.status, 200, 'the real password signs in');
        setCookie = response.headers.get('set-cookie') ?? '';
        cookie = setCookie.split(';')[0] ?? '';
    });

    test('session cookie is a random __Host- token, HttpOnly, Secure and SameSite=Strict, and it really signs in', async () => {
        assert.match(cookie, /^__Host-admin_session=[A-Za-z0-9_-]{43}$/);
        assert.match(setCookie, /HttpOnly/);
        assert.match(setCookie, /Secure/);
        assert.match(setCookie, /SameSite=Strict/);
        assert.match(setCookie, /Path=\/;/);
        assert.doesNotMatch(setCookie, /Domain=/i);
        assert.match(setCookie, /Max-Age=28800/);
        const session = (await (await call('/api/admin/session', { cookie })).json()) as { signedIn: boolean };
        assert.equal(session.signedIn, true);
    });

    test('SQL injection in ids is refused and the tables survive', async () => {
        for (const id of ['1%20or%201=1', '1;drop%20table%20messages', "1'--", '-1', '0', '99999999999', 'abc']) {
            const response = await call(`/api/admin/messages?id=${id}`, { method: 'DELETE', cookie });
            assert.equal(response.status, 400, `id=${id}`);
        }
        for (const id of ['1 or 1=1', 1.5, -3, '1']) {
            const response = await call('/api/admin/messages', { method: 'PATCH', body: { id, read: true }, cookie });
            assert.equal(response.status, 400, `PATCH id=${String(id)}`);
        }
        assert.equal((await call('/api/admin/messages', { cookie })).status, 200, 'messages table still there');
        assert.equal((await call('/api/admin/projects', { cookie })).status, 200, 'projects table still there');
    });

    test('a stolen cookie used from another site still cannot change anything', async () => {
        const response = await call('/api/admin/messages?id=1', { method: 'DELETE', cookie, origin: 'https://evil.example' });
        assert.equal(response.status, 403);
    });

    test('HTML and scripts in a message are stored as plain text, not run', async () => {
        const name = '<img src=x onerror=alert(1)>';
        const message = `<script>alert("xss")</script> '; drop table messages; --`;
        const sent = await call('/api/contact', { method: 'POST', body: { name, email: 'tester@example.com', message } });
        assert.equal(sent.status, 201);
        const { messages } = (await (await call('/api/admin/messages', { cookie })).json()) as { messages: { id: number; name: string; message: string }[] };
        const stored = messages.find(item => item.name === name);
        assert.ok(stored, 'stored unchanged');
        assert.equal(stored.message, message);
        assert.equal((await call(`/api/admin/messages?id=${stored.id}`, { method: 'DELETE', cookie })).status, 200);
    });

    test('project editor refuses dangerous links, covers and unknown fields', async () => {
        const { projects } = (await (await call('/api/admin/projects', { cookie })).json()) as { projects: (Record<string, unknown> & { id: number })[] };
        const first = projects[0];
        assert.ok(first);
        const { id, order, updatedAt, ...project } = first;
        const attempts: Record<string, unknown>[] = [
            { ...project, cover: 'javascript:alert(1)' },
            { ...project, cover: '../../.env' },
            { ...project, cover: 'https://evil.example/x.png' },
            { ...project, links: [{ url: 'javascript:alert(1)', label: { en: 'x', fr: 'x' } }] },
            { ...project, links: [{ url: 'data:text/html,<script>alert(1)</script>', label: { en: 'x', fr: 'x' } }] },
            { ...project, slug: "x'; drop table projects; --" },
            { ...project, isAdmin: true }
        ];
        for (const attempt of attempts) {
            const response = await call('/api/admin/projects', { method: 'PUT', body: { id, project: attempt }, cookie });
            assert.equal(response.status, 400, JSON.stringify(attempt).slice(0, 80));
        }
    });

    test('two-step sign-in: the right password alone is not enough', { skip: !TOTP && 'two-step sign-in is off' }, async () => {
        const noCode = await call('/api/admin/session', { method: 'POST', body: { password: PASSWORD } });
        assert.equal(noCode.status, 401);
        assert.equal(await errorOf(noCode), 'wrong_credentials');
        const now = stepAt(Date.now());
        const wrong = ['000000', '123456'].find(code => TOTP && ![now - 1, now, now + 1].some(step => codeAt(TOTP, step) === code)) ?? '999999';
        const badCode = await call('/api/admin/session', { method: 'POST', body: { password: PASSWORD, code: wrong } });
        assert.equal(badCode.status, 401);
        assert.equal(await errorOf(badCode), 'wrong_credentials', 'same answer as a wrong password');
    });

    test('two-step sign-in: a code that was already used is refused (no replay)', { skip: !TOTP && 'two-step sign-in is off' }, async () => {
        assert.ok(usedCode);
        const replay = await call('/api/admin/session', { method: 'POST', body: { password: PASSWORD, code: usedCode } });
        assert.equal(replay.status, 401);
    });

    test('signing out kills the session on the server (a copied cookie stops working)', async () => {
        assert.equal((await call('/api/admin/messages', { cookie })).status, 200);
        assert.equal((await call('/api/admin/session', { method: 'DELETE', cookie })).status, 200);
        assert.equal((await call('/api/admin/messages', { cookie })).status, 401);
    });
});

describe('brute force (runs last)', () => {
    test('repeated wrong passwords are blocked within 5 tries, even the right one afterwards', async () => {
        let blockedAt = 0;
        for (let attempt = 1; attempt <= 8; attempt++) {
            const response = await call('/api/admin/session', { method: 'POST', body: credentials(`guess-${attempt}`, TOTP ? '000000' : undefined) });
            if (response.status === 429) {
                blockedAt = attempt;
                assert.ok(Number(response.headers.get('retry-after')) > 0);
                break;
            }
            assert.equal(response.status, 401);
        }
        assert.ok(blockedAt > 0 && blockedAt <= 6, `blocked at attempt ${blockedAt}`);
        const real = await call('/api/admin/session', { method: 'POST', body: credentials(PASSWORD) });
        assert.equal(real.status, 429, 'even the correct password waits once blocked');
    });
});
