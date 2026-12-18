// First step of npm run build: empties dist/ and copies public/ into it.
// dist/ is the only folder Vercel serves as files. After this step, the admin page's
// script is compiled into it and build-site.ts adds the generated pages. Server code,
// sources, tests and settings never go in; the API runs from api/ as Vercel functions.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
rmSync(`${root}dist`, { recursive: true, force: true });
mkdirSync(`${root}dist`);
cpSync(`${root}public`, `${root}dist`, { recursive: true });
console.log('dist/ ready: copied public/');
