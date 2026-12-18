// Sets the admin password: npm run admin:password
// You type the password twice (nothing is shown on screen). Only its scrypt hash is
// written to .env (ADMIN_PASSWORD_HASH), with a new SESSION_SECRET; any plain-text
// password line is removed. The password itself is never saved anywhere.
// Restart the server afterwards.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { hashPassword } from '../../api/_lib/password.ts';

const envFile = new URL('../../.env', import.meta.url);

/** Reads one line from the terminal without echoing it. */
function askHidden(question: string): Promise<string> {
    return new Promise((resolve, reject) => {
        const input = process.stdin;
        if (!input.isTTY) {
            reject(new Error('Run this command in a terminal.'));
            return;
        }
        process.stdout.write(question);
        input.setRawMode(true);
        input.resume();
        input.setEncoding('utf8');
        let value = '';
        const onData = (chunk: string) => {
            for (const char of chunk) {
                if (char === '\u0003') { // Ctrl+C
                    input.setRawMode(false);
                    process.stdout.write('\n');
                    process.exit(1);
                } else if (char === '\r' || char === '\n') {
                    input.setRawMode(false);
                    input.pause();
                    input.off('data', onData);
                    process.stdout.write('\n');
                    resolve(value);
                    return;
                } else if (char === '\u007f' || char === '\b') {
                    value = value.slice(0, -1);
                } else if (char >= ' ') {
                    value += char;
                }
            }
        };
        input.on('data', onData);
    });
}

function setLine(text: string, name: string, value: string | null): string {
    const lines = text.split(/\r?\n/).filter(line => !line.startsWith(`${name}=`));
    if (value !== null) lines.push(`${name}=${value}`);
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

// With --random, no typing is needed: a strong random password is created and shown
// once in this terminal only (it is not saved anywhere).
const random = process.argv.includes('--random');
let password: string;
if (random) {
    password = randomBytes(18).toString('base64url');
} else {
    password = await askHidden('New admin password (at least 12 characters): ');
    if (password.length < 12) {
        console.error('Too short: use at least 12 characters.');
        process.exit(1);
    }
    if (password.length > 200) {
        console.error('Too long: use at most 200 characters.');
        process.exit(1);
    }
    if ((await askHidden('Type it again: ')) !== password) {
        console.error('The two passwords are different. Nothing was changed.');
        process.exit(1);
    }
}

const hash = await hashPassword(password);
let env = existsSync(envFile) ? readFileSync(envFile, 'utf8') : '';
env = env.split(/\r?\n/).filter(line => !/^# Local admin password/.test(line)).join('\n');
env = setLine(env, 'ADMIN_PASSWORD_DEV', null);
env = setLine(env, 'ADMIN_PASSWORD_HASH', hash);
env = setLine(env, 'SESSION_SECRET', randomBytes(32).toString('base64url'));
writeFileSync(envFile, env, { mode: 0o600 });
if (random) {
    console.log('\nYour new admin password (shown only now; save it in a password manager):\n');
    console.log(`    ${password}\n`);
}
console.log('Done: only the hash was saved in .env. Restart the server (npm run dev) and sign in with the new password.');
