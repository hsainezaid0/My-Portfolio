// Turns on two-step sign-in for the admin: npm run admin:2fa
// Creates a new random secret, saves it in .env (ADMIN_TOTP_SECRET) and shows a QR
// code to scan with an authenticator app (Google Authenticator, Authy, 1Password…).
// The secret is shown only in this terminal. Restart the server afterwards.
// To turn it off again: npm run admin:2fa -- --off
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import QRCode from 'qrcode';
import { base32Encode } from '../../api/_lib/totp.ts';

const envFile = new URL('../../.env', import.meta.url);
let env = existsSync(envFile) ? readFileSync(envFile, 'utf8') : '';
const lines = env.split(/\r?\n/).filter(line => !line.startsWith('ADMIN_TOTP_SECRET='));

if (process.argv.includes('--off')) {
    writeFileSync(envFile, lines.join('\n').trimEnd() + '\n', { mode: 0o600 });
    console.log('Two-step sign-in is off. Restart the server.');
    process.exit(0);
}

// 160 random bits, the size RFC 6238 recommends for HMAC-SHA1.
const secret = base32Encode(randomBytes(20));
lines.push(`ADMIN_TOTP_SECRET=${secret}`);
env = lines.join('\n').trimEnd() + '\n';
writeFileSync(envFile, env, { mode: 0o600 });

const label = encodeURIComponent('Zaid Hsaine portfolio:admin');
const uri = `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent('Zaid Hsaine portfolio')}&algorithm=SHA1&digits=6&period=30`;

console.log('\nTwo-step sign-in is on. Scan this QR code with your authenticator app:\n');
console.log(await QRCode.toString(uri, { type: 'terminal', small: true, errorCorrectionLevel: 'M' }));
console.log('Or type this setup key in the app (time-based, 6 digits):\n');
console.log(`    ${secret.match(/.{1,4}/g)?.join(' ') ?? secret}\n`);
console.log('Then restart the server (npm run dev). Signing in now asks for the code shown in the app.');
console.log('Keep the setup key somewhere safe: it is the only way to add the account to a new phone.');
