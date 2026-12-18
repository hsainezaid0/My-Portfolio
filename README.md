# Zaid Hsaine — Portfolio

My personal portfolio, presenting my background, skills and projects in software development and cybersecurity. I am a computer science student at EMSI, on exchange at EPITECH Paris.

[Website](https://zaidhsaine.com) · [GitHub](https://github.com/hsainezaid0) · [Online CV](https://hsainezaid0.github.io/CV---RESUME/)

## Features

- Five pages: Home, About, Skills, Projects and Contact.
- Responsive layouts with a floating navigation dock on mobile.
- A terminal-inspired interface with an animated particle background.
- A 3D threat map on the home page: a WebGL Earth crossed by simulated attacks, with a counter for each of the seven types. Drag it to turn it. Coastlines and borders come from Natural Earth, city lights from NASA Earth Observatory / NOAA (see `docs/earth-maps/`).
- A working terminal on the home page: type `help` to see the commands.
- An education diagram on the About page, with a path that draws itself as you scroll.
- A Projects page with illustrated cards, category filters and a preview window for each project.
- A search window on every page: press Ctrl+K (Cmd+K on a Mac) or `/` to find a page, a project or a skill area, switch theme or language, or copy the email address.
- Animations: content arrives blurred and settles in, cards lean towards the mouse with a light that follows it, sections tip up as they scroll into view, and the theme switch spreads in a circle. All of them stop for visitors who prefer reduced motion.
- Scroll reveals, a typing effect and support for reduced-motion preferences.
- A contact form connected to FormSubmit.
- A custom SVG favicon and technology icons.
- English and French versions, with a light and a dark theme.
- Self-hosted fonts: Inter for text and JetBrains Mono for terminal accents.
- A custom 404 page, a message confirmation page, `robots.txt` and `sitemap.xml`.

## Built with

HTML, CSS and vanilla JavaScript (Canvas and WebGL for the animations), with no framework. A small TypeScript build makes the English and French pages, and the API is TypeScript on Vercel with Postgres.

## Run locally

Clone the repository and enter its directory:

```sh
git clone https://github.com/hsainezaid0/My-Portfolio.git
cd My-Portfolio
```

With Node.js 23.6 or newer:

```sh
npm install
npm run dev
```

Then visit [localhost:8650](http://localhost:8650). This builds the site into `dist/` and serves it. Stop the server with `Ctrl+C`.

The contact form uses an external service and requires an internet connection. Submitting it sends a real message to the configured recipient.

### With the admin dashboard and the assistant

The pages in `dist/` work on any static host, but two features need the server code in `api/`:

- **Admin dashboard** (`/admin.html`): an inbox of contact-form messages and a project editor. Edited projects replace the cards written in the HTML on the Projects and home pages.
- **"Ask about Zaid" assistant**: a chat panel that answers only from this site's content, using a model on Groq.

The server and the dashboard are written in strict TypeScript. Node.js 23.6 or newer runs the `.ts` files directly; only the dashboard's browser code is compiled (`src/admin/admin.ts` → `dist/js/admin.js`).

```sh
cp .env.example .env
npm run admin:hash -- "a long password"   # paste the two printed lines into .env
npm run dev
```

Then visit [localhost:8650](http://localhost:8650). On your computer the database is a local Postgres (PGlite) kept in `.data/`. Only one program can open it at a time (a lock in `.data/pglite.lock` stops a second server or script, which could damage it); set `GROQ_API_KEY` in `.env` to turn the assistant on.

| Command | What it does |
| --- | --- |
| `npm run admin:password` | Sets the admin password: typed hidden, only its scrypt hash is saved in `.env` (`-- --random` creates one for you) |
| `npm run admin:2fa` | Turns on two-step sign-in and shows a QR code for your authenticator app (`-- --off` turns it off) |
| `npm run typecheck` | Checks all TypeScript (server, tests and dashboard) in strict mode |
| `npm test` | Runs the security tests against the running local server (set `ADMIN_TEST_PASSWORD` for the run) |
| `npm run check:secrets` | Scans every file git would publish for keys, hashes and secrets |
| `npm run admin:check` | Tells you, on your computer only, whether your admin password or code is the wrong part |
| `npm run admin:unlock` | Clears the login lock after too many wrong passwords (stop the server first: it refuses to run while the server is on) |

### Keeping secrets out of GitHub

- `.env` (password hash, session secret, API keys) and `.data/` (the local database) are in `.gitignore`. Only `.env.example`, with empty values, is published.
- The admin password is never stored in plain text, only as a scrypt hash. Set it with `npm run admin:password`.
- Before every commit, `.githooks/pre-commit` runs `npm run check:secrets` and refuses the commit if a key or secret is found. After cloning, turn it on once with `git config core.hooksPath .githooks`.
- Online, put the same values in the host's environment settings (for example Vercel → Settings → Environment Variables), never in a file.

To run the security tests without writing the password anywhere (PowerShell):

```powershell
$env:ADMIN_TEST_PASSWORD = Read-Host "Admin password" -MaskInput; npm test; Remove-Item Env:ADMIN_TEST_PASSWORD
```

Online, these features need a host that runs the `api/` functions (Vercel, configured by `vercel.json`) instead of GitHub Pages, a Postgres database (`DATABASE_URL`, for example Neon) and the same variables as `.env`. Check the API on a Vercel preview before switching the domain: the `.ts` import paths are made for Node's own TypeScript support. Without the API, the site still works as plain pages: the cards come from the HTML and the assistant button stays hidden.

### Security of the admin

- **No SQL injection:** the database only accepts queries built with the `sql` tag (`api/_lib/sql.ts`), which sends every value as a separate parameter.
- **Strict input checks:** every request body and id is validated with zod (`api/_lib/schemas.ts`). Unknown fields, wrong types, oversized bodies, `javascript:` links and outside images are refused.
- **Login:** the password is stored only as a scrypt hash (64 MB of memory per guess, `api/_lib/password.ts`) and compared in constant time. There are 5 tries per 15 minutes per visitor and 50 wrong passwords per hour for the whole site. Older hashes still work; `npm run admin:password` upgrades them.
- **Two-step sign-in:** with `ADMIN_TOTP_SECRET` set (`npm run admin:2fa`), sign-in also needs the 6-digit code from an authenticator app (RFC 6238). A wrong password and a wrong code get the same answer, and each code works only once.
- **Closed unless fully protected online:** on Vercel the admin only switches on with a valid password hash, two-step sign-in and a `SESSION_SECRET` of at least 32 characters. If one is missing, the dashboard answers 503 instead of running half-protected.
- **Not advertised:** the admin page is not listed in `robots.txt`; its `noindex` header keeps search engines away.
- **Sessions:** a random 256-bit token sits in a `__Host-` cookie that is HttpOnly, Secure and SameSite=Strict, on this computer too. Only its hash is stored, it ends after 8 hours or 30 minutes without use, and signing out deletes it on the server. Each session is tied to the current credentials: changing the password, the two-step key or `SESSION_SECRET` signs out every open session at once.
- **No cross-site requests:** every API that changes data requires JSON from this site's own origin.
- **No flooding:** contact messages are limited to 5 per hour per visitor and 100 per day for the whole site; the assistant to 20 questions per hour per visitor and 300 per day.
- **No script injection:** the dashboard shows all data as text (no `innerHTML`), and `admin.html` has a strict Content-Security-Policy with no framing.
- **Tests:** `tests/security.test.ts` attacks all of the above, and `tests/totp.test.ts` checks the codes against the RFC 6238 values (46 tests in all).

## Project structure

```text
My-Portfolio/
├── public/               Files sent to the browser exactly as they are
│   ├── css/              style.css (shared), features.css (sections), admin.css
│   ├── js/shared/        Scripts used on every page
│   ├── js/pages/         Scripts for one page or one section
│   ├── assets/           Fonts, icons, project pictures, photo and share image
│   └── admin.html        Admin dashboard page
├── src/                  Files the build turns into something else
│   ├── pages/            The pages, written once in English
│   ├── i18n/seo.ts       Titles and descriptions per page and language
│   └── admin/            The dashboard's code (TypeScript)
├── api/                  Server functions: contact, projects, assistant, admin/*
│   └── _lib/             Database, safe SQL, input checks, login, rate limits
├── scripts/              Build, local server and checks
│   └── admin/            Password, two-step sign-in and unlock commands
├── tests/                Security tests
├── docs/                 SEO notes and how the Earth maps are made
└── dist/                 The built site (made by npm run build, not in git)
```

| Looking for | Open |
| --- | --- |
| The text of a page | `src/pages/` |
| The French translation | `public/js/shared/translations.js` |
| The threat-map Earth | `public/js/pages/globe.js` |
| The home page terminal | `public/js/pages/terminal.js` |
| Search, theme, languages, assistant | `public/js/shared/` |
| How the English and French pages are made | `scripts/build-site.ts` |
| Login and security code | `api/_lib/` |

The files left at the root are there because their tools expect them: `package.json`, `tsconfig.json`, `vercel.json`, `.env.example` and the ignore files. `CNAME` is only used by GitHub Pages.

## Editing the portfolio

1. Edit the English page in `src/pages/` and add the French text to `public/js/shared/translations.js`. `npm run build:report` lists text that still has no translation.
2. Run `npm run build:site`, then reload the page. Changes in `public/` show up without a build.
3. After changing a CSS or JavaScript file, update its `?v=` value in each page so browsers load the new version.

To add a project, copy one `<li class="project-tile">` block in `src/pages/projects.html`, give it a new `id`, a `data-category` and a picture in `public/assets/projects/`, then update the numbers in the filter buttons. The terminal's answers are written in `terminal.js`: update them when the pages change. See `docs/SEO.md` for the SEO setup.

If you adapt the site, change the contact form recipient in `src/pages/contact.html` and the site address in `src/i18n/seo.ts`.

## Contact

Use the [contact page](https://zaidhsaine.com/contact.html) or email [hsainezaid@gmail.com](mailto:hsainezaid@gmail.com).
