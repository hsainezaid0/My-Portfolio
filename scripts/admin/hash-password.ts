// Prints the ADMIN_PASSWORD_HASH and SESSION_SECRET lines for .env:
//   npm run admin:hash -- "a long password"
// With no argument, it creates a strong random password and prints it once.
import { randomBytes } from 'node:crypto';
import { hashPassword } from '../../api/_lib/password.ts';

const given = process.argv[2];
const password = given ?? randomBytes(18).toString('base64url');
if (password.length < 12) {
    console.error('Use a password of at least 12 characters.');
    process.exit(1);
}
if (!given) console.log(`Password (keep it somewhere safe): ${password}`);
console.log(`ADMIN_PASSWORD_HASH=${await hashPassword(password)}`);
console.log(`SESSION_SECRET=${randomBytes(32).toString('base64url')}`);
