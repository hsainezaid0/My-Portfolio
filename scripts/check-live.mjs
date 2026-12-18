// Checks a deployed copy of the site from the outside: pages, security headers,
// private files, the API and the database. Sends no password and changes nothing.
//   node scripts/check-live.mjs https://zaid-hsaine-portfolio.vercel.app
const base = (process.argv[2] || 'https://zaid-hsaine-portfolio.vercel.app').replace(/\/$/, '');
let failed = 0;
const line = (ok, text) => {
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${text}`);
};

async function get(path, init) {
    try {
        return await fetch(base + path, { redirect: 'manual', ...init });
    } catch (error) {
        return { status: 0, headers: new Headers(), text: async () => String(error), json: async () => ({}) };
    }
}

for (const path of ['/', '/en/', '/fr/', '/en/about.html', '/en/skills.html', '/en/projects.html', '/en/contact.html', '/fr/projects.html',
    '/sitemap.xml', '/robots.txt', '/assets/zaid-hsaine.jpg', '/css/style.css', '/css/features.css', '/js/shared/script.js', '/js/pages/globe.js', '/js/admin.js', '/admin.html']) {
    const response = await get(path);
    line(response.status === 200, `${response.status} ${path}`);
}

const old = await get('/projects.html');
line([301, 308].includes(old.status) && (old.headers.get('location') || '').endsWith('/en/projects.html'), `old address /projects.html redirects (${old.status} -> ${old.headers.get('location')})`);

for (const path of ['/.env', '/.env.local', '/server.ts', '/scripts/dev-server.ts', '/src/admin/admin.ts', '/api/_lib/auth.ts', '/.data/pglite/PG_VERSION', '/package.json', '/.vercel/project.json']) {
    const response = await get(path);
    const body = await response.text();
    line(response.status === 404 && !/ADMIN_PASSWORD|SESSION_SECRET|GROQ|scrypt|postgres:\/\//.test(body), `${response.status} ${path} (private, must be 404)`);
}

const page = await get('/en/');
line(/max-age=\d+/.test(page.headers.get('strict-transport-security') || ''), 'HTTPS is enforced (HSTS)');
line(page.headers.get('x-frame-options') === 'DENY', 'the site cannot be framed by other sites');
const admin = await get('/admin.html');
line(/frame-ancestors 'none'/.test(admin.headers.get('content-security-policy') || ''), 'admin page has its strict Content-Security-Policy');
line(/noindex/.test(admin.headers.get('x-robots-tag') || ''), 'admin page is hidden from search engines');

const session = await get('/api/admin/session');
const state = await session.json().catch(() => ({}));
line(session.status === 200 && state.configured === true, `admin is configured online (configured=${state.configured})`);
line(state.twoFactor === true, `two-step sign-in is on (twoFactor=${state.twoFactor})`);
line(state.signedIn === false, 'nobody is signed in without a cookie');

const projects = await get('/api/projects');
const list = await projects.json().catch(() => ({}));
line(projects.status === 200 && Array.isArray(list.projects) && list.projects.length > 0, `database works: /api/projects returns ${Array.isArray(list.projects) ? list.projects.length : 0} projects`);

const assistant = await get('/api/assistant');
const ai = await assistant.json().catch(() => ({}));
line(assistant.status === 200 && ai.available === true, `assistant is available (available=${ai.available})`);

const inbox = await get('/api/admin/messages');
line(inbox.status === 401, `inbox refuses visitors without a session (${inbox.status})`);
const forged = await get('/api/admin/messages', { headers: { Cookie: '__Host-admin_session=' + 'A'.repeat(43) } });
line(forged.status === 401, `a forged session cookie is refused (${forged.status})`);
const crossSite = await get('/api/admin/session', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' }, body: '{"password":"x"}' });
line(crossSite.status === 403, `a sign-in attempt from another website is refused (${crossSite.status})`);

console.log(failed ? `\n${failed} check(s) failed.` : '\nAll checks passed.');
