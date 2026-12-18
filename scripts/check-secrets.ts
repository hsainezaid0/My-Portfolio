// Stops secrets from reaching GitHub: npm run check:secrets
// Also runs automatically before every commit (.githooks/pre-commit).
// It looks at every file git would include (committed, staged or new and not
// ignored) for API keys, password hashes, session secrets and database URLs,
// and checks that .env and the local database are ignored by git.
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';

const PATTERNS: [string, RegExp][] = [
    ['Groq API key', /gsk_[A-Za-z0-9]{20,}/],
    ['sk- API key', /\bsk-[A-Za-z0-9_-]{20,}/],
    ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{30,}/],
    ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
    ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
    ['admin password hash', /scrypt2?:(?:\d+:)?[A-Za-z0-9+/=]{16,}:[A-Za-z0-9+/=]{40,}/],
    ['plain admin password', /^ADMIN_PASSWORD(?:_DEV)?=\S+/m],
    ['session secret', /^SESSION_SECRET=\S+/m],
    ['database URL with a password', /postgres(?:ql)?:\/\/[^\s:@/'"`]+:[^\s@'"`]+@/]
];

const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' });

const problems: string[] = [];
for (const path of ['.env', '.data/', 'node_modules/']) {
    try {
        git('check-ignore', '-q', path);
    } catch {
        problems.push(`${path} is not ignored by git: add it to .gitignore`);
    }
}
for (const path of git('ls-files', '--cached', '--', '.env', '.data').split('\n').filter(Boolean)) {
    problems.push(`${path} is tracked by git: run "git rm --cached ${path}"`);
}

const files = git('ls-files', '--cached', '--others', '--exclude-standard').split('\n').filter(Boolean);
for (const file of files) {
    let size: number;
    try {
        size = statSync(file).size;
    } catch {
        continue; // deleted in the working tree
    }
    if (size > 2_000_000 || /\.(?:png|jpe?g|webp|avif|ico|woff2?|pdf)$/i.test(file)) continue;
    const text = readFileSync(file, 'utf8');
    for (const [name, pattern] of PATTERNS) {
        const match = pattern.exec(text);
        if (!match) continue;
        // Lines that build the value in code (`${...}`) or are .env.example placeholders are fine.
        const line = text.slice(text.lastIndexOf('\n', match.index) + 1, text.indexOf('\n', match.index) >>> 0);
        if (line.includes('${')) continue;
        const lineNumber = text.slice(0, match.index).split('\n').length;
        problems.push(`${file}:${lineNumber}: looks like a ${name}`);
    }
}

if (problems.length) {
    console.error('Secrets check failed. Nothing should be committed until these are fixed:');
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
}
console.log(`Secrets check passed: ${files.length} files checked, .env and .data are ignored.`);
