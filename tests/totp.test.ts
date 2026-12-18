// Two-step codes: checked against the official RFC 6238 test values, plus the
// rules that matter for security (clock window, wrong formats).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { base32Decode, base32Encode, codeAt, matchingStep, stepAt } from '../api/_lib/totp.ts';

// RFC 6238, appendix B (SHA-1): secret "12345678901234567890", 8-digit codes.
const RFC_SECRET = Buffer.from('12345678901234567890');
const VECTORS: [number, string][] = [
    [59, '94287082'], [1111111109, '07081804'], [1111111111, '14050471'],
    [1234567890, '89005924'], [2000000000, '69279037'], [20000000000, '65353130']
];

test('codes match the RFC 6238 test values', () => {
    for (const [seconds, expected] of VECTORS) {
        assert.equal(codeAt(RFC_SECRET, stepAt(seconds * 1000), 8), expected, `t=${seconds}`);
    }
});

test('base32 round-trips (the format authenticator apps use)', () => {
    const bytes = Buffer.from('12345678901234567890');
    assert.equal(base32Encode(bytes), 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    assert.deepEqual(base32Decode('GEZD GNBV GY3T QOJQ GEZD GNBV GY3T QOJQ'), bytes);
});

test('the current code and its neighbours are accepted, older ones are not', () => {
    const now = 1_800_000_000_000;
    const step = stepAt(now);
    assert.equal(matchingStep(RFC_SECRET, codeAt(RFC_SECRET, step), now), step);
    assert.equal(matchingStep(RFC_SECRET, codeAt(RFC_SECRET, step - 1), now), step - 1);
    assert.equal(matchingStep(RFC_SECRET, codeAt(RFC_SECRET, step + 1), now), step + 1);
    assert.equal(matchingStep(RFC_SECRET, codeAt(RFC_SECRET, step - 2), now), null);
    assert.equal(matchingStep(RFC_SECRET, codeAt(RFC_SECRET, step + 3), now), null);
});

test('malformed codes are refused', () => {
    for (const code of ['', '12345', '1234567', 'abcdef', '12 345', "1' or 1=1", '١٢٣٤٥٦']) {
        assert.equal(matchingStep(RFC_SECRET, code), null, code);
    }
});
