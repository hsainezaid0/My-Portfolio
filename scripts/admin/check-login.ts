// Tells you which part of your admin sign-in is wrong: npm run admin:check
// The login page answers "wrong password or code" on purpose, so an attacker can't
// tell which one failed. This command runs only on your computer, with your .env,
// and checks the password and the code separately. Nothing is saved or sent.
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { isLegacyHash, parseHash, verifyPassword } from '../../api/_lib/password.ts';
import { base32Decode, codeAt, matchingStep, stepAt } from '../../api/_lib/totp.ts';

const envFile = new URL('../../.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

/** Reads a line; with `hidden`, typed characters are shown as "*". */
async function ask(question: string, hidden: boolean): Promise<string> {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
        const write = (rl as unknown as { _writeToOutput: (text: string) => void });
        write._writeToOutput = (text: string) => {
            if (text.includes(question)) process.stdout.write(text);
            else if (text.includes('\n') || text.includes('\r')) process.stdout.write('\n');
            else process.stdout.write('*'.repeat(text.length));
        };
    }
    const answer = await rl.question(question);
    rl.close();
    return answer;
}

const stored = process.env.ADMIN_PASSWORD_HASH ?? '';
if (!parseHash(stored)) {
    console.log('No admin password is set in .env. Run: npm run admin:password -- --random');
    process.exit(1);
}

const password = await ask('Admin password: ', true);
const passwordOk = await verifyPassword(password, stored);
console.log(passwordOk
    ? 'Password: correct.'
    : 'Password: WRONG. If you lost it, make a new one with: npm run admin:password -- --random');
if (passwordOk && isLegacyHash(stored)) console.log('Tip: your password uses the older, weaker hash. Run npm run admin:password to upgrade it.');

const secretText = process.env.ADMIN_TOTP_SECRET ?? '';
if (!/^[A-Z2-7]{32,}$/.test(secretText)) {
    console.log('Two-step sign-in is off, so no code is needed.');
    process.exit(0);
}
const code = (await ask('6-digit code from your app: ', false)).replace(/\s/g, '');
const secret = base32Decode(secretText);
const step = matchingStep(secret, code);
if (step !== null) {
    console.log('Code: correct for this moment. (On the sign-in page, each code works only once: use a fresh one.)');
} else {
    // Look further around now, to spot a phone clock that is off, or an old app entry.
    const now = stepAt(Date.now());
    let off: number | null = null;
    for (let delta = -20; delta <= 20 && off === null; delta++) if (codeAt(secret, now + delta) === code) off = delta;
    if (off !== null) {
        console.log(`Code: WRONG TIME. It is the code for ${Math.abs(off * 30)} seconds ${off < 0 ? 'ago' : 'from now'}: set your phone's clock to automatic.`);
    } else {
        console.log('Code: WRONG. Your app entry does not match this site. Delete the old "Zaid Hsaine portfolio" entry in the app,');
        console.log('then run "npm run admin:2fa" and scan the new QR code (restart the server afterwards).');
    }
}
process.exit(0);
