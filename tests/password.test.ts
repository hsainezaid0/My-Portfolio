// Checks the admin password hashing (api/_lib/password.ts). No server needed.
import assert from 'node:assert/strict';
import { randomBytes, scryptSync } from 'node:crypto';
import { describe, test } from 'node:test';
import { hashPassword, isLegacyHash, parseHash, SCRYPT_COST, verifyPassword } from '../api/_lib/password.ts';

describe('admin password hashing', () => {
    test('a new hash uses the current format and cost, and accepts only the right password', async () => {
        const hash = await hashPassword('correct horse battery staple');
        assert.match(hash, new RegExp(`^scrypt2:${SCRYPT_COST}:`));
        assert.equal(await verifyPassword('correct horse battery staple', hash), true);
        assert.equal(await verifyPassword('correct horse battery stapl', hash), false);
        assert.equal(await verifyPassword('', hash), false);
    });

    test('the same password gives a different hash each time (random salt)', async () => {
        assert.notEqual(await hashPassword('same password here'), await hashPassword('same password here'));
    });

    test('older hashes (scrypt, N = 16384) still work', async () => {
        const salt = randomBytes(16);
        const legacy = `scrypt:${salt.toString('base64')}:${scryptSync('old password 123', salt, 64).toString('base64')}`;
        assert.equal(isLegacyHash(legacy), true);
        assert.equal(await verifyPassword('old password 123', legacy), true);
        assert.equal(await verifyPassword('old password 124', legacy), false);
    });

    test('a missing or malformed hash never lets anyone in', async () => {
        for (const stored of ['', 'scrypt', 'plain-text-password', 'scrypt2:65536:abc:def', 'md5:abc:def']) {
            assert.equal(await verifyPassword('anything', stored), false, stored);
        }
    });

    test('a hash with an absurd or too-weak cost is refused (no memory blow-up, no weak hash)', () => {
        const salt = randomBytes(16).toString('base64');
        const hash = randomBytes(64).toString('base64');
        for (const cost of [1024, 8192, 65535, 2097152, 9999999]) {
            assert.equal(parseHash(`scrypt2:${cost}:${salt}:${hash}`), null, String(cost));
        }
        assert.notEqual(parseHash(`scrypt2:65536:${salt}:${hash}`), null);
    });
});
