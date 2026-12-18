// Admin password hashing, shared by the server and the scripts.
//
// Format of ADMIN_PASSWORD_HASH:
//   scrypt2:<N>:<salt>:<hash>   current: scrypt with cost N (2^16 = 64 MB of memory per
//                               try), r = 8, p = 1; salt 16 random bytes, hash 64 bytes
//   scrypt:<salt>:<hash>        older hashes (N = 2^14): still accepted; set the password
//                               again (npm run admin:password) to upgrade them
// A copy of the hash cannot be turned back into the password: each guess costs an
// attacker 64 MB of memory and a noticeable fraction of a second.
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';

export const SCRYPT_COST = 65536;
const R = 8;
const P = 1;
const KEY_LENGTH = 64;
const MIN_COST = 16384;
const MAX_COST = 1048576;

const B64 = '[A-Za-z0-9+/=]';
const CURRENT = new RegExp(`^scrypt2:(\\d{5,7}):(${B64}{16,}):(${B64}{40,})$`);
const LEGACY = new RegExp(`^scrypt:(${B64}{16,}):(${B64}{40,})$`);

type Parsed = { cost: number; salt: Buffer; hash: Buffer };

function derive(password: string, salt: Buffer, cost: number, length: number): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        // maxmem: scrypt needs 128 * N * r bytes; leave room above that.
        scryptCallback(password.normalize('NFKC'), salt, length, { N: cost, r: R, p: P, maxmem: 256 * cost * R }, (error, key) =>
            error ? reject(error) : resolve(key));
    });
}

export function parseHash(value: string): Parsed | null {
    const current = CURRENT.exec(value);
    if (current) {
        const cost = Number(current[1]);
        // A power of two within sensible bounds (refuses a hash that would make the
        // server allocate gigabytes, or one so cheap it protects nothing).
        if (cost < MIN_COST || cost > MAX_COST || (cost & (cost - 1)) !== 0) return null;
        return { cost, salt: Buffer.from(current[2] ?? '', 'base64'), hash: Buffer.from(current[3] ?? '', 'base64') };
    }
    const legacy = LEGACY.exec(value);
    if (legacy) return { cost: MIN_COST, salt: Buffer.from(legacy[1] ?? '', 'base64'), hash: Buffer.from(legacy[2] ?? '', 'base64') };
    return null;
}

export function isLegacyHash(value: string): boolean {
    return LEGACY.test(value);
}

export async function hashPassword(password: string): Promise<string> {
    const salt = randomBytes(16);
    const hash = await derive(password, salt, SCRYPT_COST, KEY_LENGTH);
    return `scrypt2:${SCRYPT_COST}:${salt.toString('base64')}:${hash.toString('base64')}`;
}

const DUMMY = { cost: SCRYPT_COST, salt: Buffer.alloc(16, 7), hash: Buffer.alloc(KEY_LENGTH) };

/**
 * Checks a password against a stored hash, in constant time. When the stored hash is
 * missing or malformed, the same work is still done (and false returned), so the
 * response time never tells an attacker anything.
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
    const parsed = parseHash(stored);
    const target = parsed ?? DUMMY;
    const actual = await derive(password, target.salt, target.cost, target.hash.length);
    return parsed !== null && actual.length === target.hash.length && timingSafeEqual(actual, target.hash);
}
