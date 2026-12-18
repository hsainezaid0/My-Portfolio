// Local server: `npm run dev`, then open http://localhost:8650
// Serves public/ (so CSS and JavaScript edits show at once) and then the generated
// pages in dist/, and runs the handlers in /api the same way a host would
// online. Settings come from the .env file (see .env.example).
import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer, type ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseBusyError, getDb } from '../api/_lib/db.ts';
import type { Handler } from '../api/_lib/http.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
// ENV_FILE lets the tests start a separate server with throw-away settings.
const envFile = process.env.ENV_FILE || join(root, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);
const port = Number(process.env.PORT) || 8650;

const TYPES: Record<string, string> = {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
    '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.pdf': 'application/pdf'
};
// Only these two folders are ever sent to the browser: server code, sources and
// settings live outside them.
const SERVED = [join(root, 'public'), join(root, 'dist')];

// The admin page only runs its own files: no inline code, no outside sources, no framing.
const ADMIN_CSP = [
    "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", "font-src 'self'",
    "connect-src 'self'", "form-action 'self'", "base-uri 'none'", "frame-ancestors 'none'"
].join('; ');

function securityHeaders(res: ServerResponse, file: string): void {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    if (file.endsWith(`${sep}admin.html`)) {
        res.setHeader('Content-Security-Policy', ADMIN_CSP);
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.setHeader('Cache-Control', 'no-store');
    } else {
        res.setHeader('Cache-Control', 'no-cache');
    }
}

async function serveApi(req: Parameters<Handler>[0], res: ServerResponse, pathname: string): Promise<boolean> {
    if (!/^\/api\/[a-z-]+(?:\/[a-z-]+)?$/.test(pathname)) return false;
    const file = join(root, `${pathname}.ts`);
    if (!existsSync(file)) return false;
    const module = (await import(pathToFileURL(file).href)) as { default: Handler };
    await module.default(req, res);
    return true;
}

async function serveFile(res: ServerResponse, pathname: string): Promise<boolean> {
    let relative: string;
    try {
        relative = decodeURIComponent(pathname).replace(/^\/+/, '') || 'index.html';
    } catch {
        return false;
    }
    const parts = relative.split('/');
    if (parts.some(part => part.startsWith('.') || part.includes('\\'))) return false;
    for (const folder of SERVED) {
        if (await sendFrom(folder, relative, res)) return true;
    }
    return false;
}

async function sendFrom(folder: string, relative: string, res: ServerResponse): Promise<boolean> {
    let file = normalize(join(folder, relative));
    if (file !== folder && !file.startsWith(folder + sep)) return false;
    try {
        if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
        const type = TYPES[extname(file).toLowerCase()];
        if (!type) return false;
        const body = await readFile(file);
        securityHeaders(res, file);
        res.writeHead(200, { 'Content-Type': type });
        res.end(body);
        return true;
    } catch {
        return false;
    }
}

createServer(async (req, res) => {
    let pathname: string;
    try {
        pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
    } catch {
        res.writeHead(400).end();
        return;
    }
    try {
        if (pathname.startsWith('/api/')) {
            if (await serveApi(req, res, pathname)) return;
        } else if (await serveFile(res, pathname)) return;
        const notFound = await readFile(join(root, 'dist', '404.html')).catch(() => 'Not found');
        securityHeaders(res, '404.html');
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(notFound);
    } catch (error: unknown) {
        console.error(error);
        if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Server error');
    }
}).listen(port, async () => {
    // Open the database now, so the server holds its lock from the start and any
    // other program (like npm run admin:unlock) is told to wait.
    try {
        await getDb();
    } catch (error: unknown) {
        console.error(error instanceof DatabaseBusyError ? error.message : error);
        process.exit(1);
    }
    console.log(`Portfolio running on http://localhost:${port}`);
    console.log(`Database: ${process.env.DATABASE_URL ? 'Postgres (DATABASE_URL)' : 'local PGlite in .data/pglite'}`);
    console.log(`Admin: ${process.env.ADMIN_PASSWORD_HASH ? 'enabled' : 'disabled (no ADMIN_PASSWORD_HASH)'}; assistant: ${process.env.GROQ_API_KEY ? 'enabled (Groq)' : 'disabled (no GROQ_API_KEY)'}`);
});
