import { describe, expect, it } from 'vitest';
import { detect } from '../../src/index.js';

// Pins the README table "The v0.1 core formats in detail": every example is found, and every
// documented limit really is a limit. If a detector improves, update the README with this test.
const found = (text: string) => detect(text).map((m) => `${m.type}:${m.value}`);

describe('README examples', () => {
  it.each([
    ['anna@example.com', 'EMAIL:anna@example.com'],
    ['+49 30 1234 5678', 'PHONE:+49 30 1234 5678'],
    ['(202) 555-0143', 'PHONE:(202) 555-0143'],
    ['DE89 3704 0044 0532 0130 00', 'IBAN:DE89 3704 0044 0532 0130 00'],
    ['4111 1111 1111 1111', 'CARD:4111 1111 1111 1111'],
    ['192.0.2.10', 'IP:192.0.2.10'],
    ['2001:db8::1', 'IP:2001:db8::1'],
  ])('finds %s', (text, expected) => {
    expect(found(text)).toEqual([expected]);
  });
});

describe('README known limits', () => {
  it('skips file names with a listed extension', () => {
    expect(found('see logo@2x.png')).toEqual([]);
  });
  it('needs a separator after the national area code', () => {
    expect(found('call 0301234567')).toEqual([]);
  });
  it('misses IBANs with dashes or a lower-case country code', () => {
    expect(found('DE89-3704-0044-0532-0130-00').some((m) => m.startsWith('IBAN:'))).toBe(false);
    expect(found('de89 3704 0044 0532 0130 00').some((m) => m.startsWith('IBAN:'))).toBe(false);
  });
  it('misses cards with mixed separators or dots', () => {
    expect(found('4111 1111-1111 1111').some((m) => m.startsWith('CARD:'))).toBe(false);
    expect(found('4111.1111.1111.1111').some((m) => m.startsWith('CARD:'))).toBe(false);
  });
  it('keeps ports and CIDR suffixes outside the IP match', () => {
    expect(found('192.0.2.10:8080')).toEqual(['IP:192.0.2.10']);
    expect(found('2001:db8::1/64')).toEqual(['IP:2001:db8::1']);
  });
  it('reports section numbers as IP, misses leading zeros, labels 8-group IDs as IP', () => {
    expect(found('1.2.3.4')).toEqual(['IP:1.2.3.4']);
    expect(found('010.0.0.1')).toEqual([]);
    expect(found('aa:bb:cc:dd:ee:ff:00:11')).toEqual(['IP:aa:bb:cc:dd:ee:ff:00:11']);
  });
});
