// Time-based one-time codes (TOTP, RFC 6238), the 6-digit codes shown by
// authenticator apps (Google Authenticator, Authy, 1Password…).
// HMAC-SHA1, 30-second steps, 6 digits: the settings every app understands.
import { createHmac, timingSafeEqual } from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const STEP_SECONDS = 30;

export function base32Encode(bytes: Buffer): string {
    let bits = 0;
    let value = 0;
    let output = '';
    for (const byte of bytes) {
        value = (value << 8) | byte;
        bits += 8;
        while (bits >= 5) {
            output += ALPHABET[(value >>> (bits - 5)) & 31];
            bits -= 5;
        }
    }
    if (bits > 0) output += ALPHABET[(value << (5 - bits)) & 31];
    return output;
}

export function base32Decode(text: string): Buffer {
    const clean = text.replace(/[\s=-]/g, '').toUpperCase();
    let bits = 0;
    let value = 0;
    const bytes: number[] = [];
    for (const char of clean) {
        const index = ALPHABET.indexOf(char);
        if (index < 0) throw new Error('invalid base32');
        value = (value << 5) | index;
        bits += 5;
        if (bits >= 8) {
            bytes.push((value >>> (bits - 8)) & 255);
            bits -= 8;
        }
    }
    return Buffer.from(bytes);
}

/** The code for one 30-second step. */
export function codeAt(secret: Buffer, step: number, digits = 6): string {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(step));
    const hmac = createHmac('sha1', secret).update(counter).digest();
    const offset = (hmac[hmac.length - 1] ?? 0) & 15;
    const binary = hmac.readUInt32BE(offset) & 0x7fffffff;
    return String(binary % 10 ** digits).padStart(digits, '0');
}

export const stepAt = (timeMs: number) => Math.floor(timeMs / 1000 / STEP_SECONDS);

/**
 * Checks a code against the current step and one step before and after (to allow
 * for clock drift). Every candidate is compared, in constant time, so timing does
 * not reveal anything. Returns the matching step (for replay protection), or null.
 */
export function matchingStep(secret: Buffer, code: string, timeMs = Date.now()): number | null {
    if (!/^\d{6}$/.test(code)) return null;
    const now = stepAt(timeMs);
    let found: number | null = null;
    for (const step of [now - 1, now, now + 1]) {
        if (timingSafeEqual(Buffer.from(codeAt(secret, step)), Buffer.from(code)) && found === null) found = step;
    }
    return found;
}
