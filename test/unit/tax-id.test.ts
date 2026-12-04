// The IdNr values here are synthetic and stand for no person; see test/corpus/README.md.
import { describe, expect, it } from 'vitest';
import {
  hasValidDigitFrequency,
  isValidTaxId,
  taxIdCheckDigit,
  taxIdDetector,
} from '../../src/detectors/tax-id.js';
import { detect, redact, restore } from '../../src/index.js';

const values = (text: string) => taxIdDetector.find(text).map((m) => m.value);

describe('taxIdCheckDigit (ISO 7064 MOD 11,10)', () => {
  it('matches the published BZSt sample', () => {
    expect(taxIdCheckDigit('8609574271')).toBe(9);
  });
  it('computes made-up numbers, including the 10 -> 0 case', () => {
    expect(taxIdCheckDigit('4715203964')).toBe(6);
    expect(taxIdCheckDigit('2938107563')).toBe(2);
    expect(taxIdCheckDigit('4715203962')).toBe(0);
  });
});

describe('hasValidDigitFrequency', () => {
  it('accepts one digit twice or three times (not in a row)', () => {
    expect(hasValidDigitFrequency('4715203964')).toBe(true);
    expect(hasValidDigitFrequency('5170582593')).toBe(true);
  });
  it('rejects all-distinct, two repeated digits, four times, and three in a row', () => {
    expect(hasValidDigitFrequency('1234567890')).toBe(false);
    expect(hasValidDigitFrequency('1123456678')).toBe(false);
    expect(hasValidDigitFrequency('1213141567')).toBe(false);
    expect(hasValidDigitFrequency('5550123478')).toBe(false);
  });
});

describe('isValidTaxId', () => {
  it('accepts made-up numbers with valid check digits', () => {
    expect(isValidTaxId('47152039646')).toBe(true);
    expect(isValidTaxId('51705825936')).toBe(true);
    expect(isValidTaxId('47152039620')).toBe(true);
  });
  it('rejects wrong check digit, leading zero, wrong length and frequency', () => {
    expect(isValidTaxId('47152039647')).toBe(false);
    expect(isValidTaxId('01234567888')).toBe(false);
    expect(isValidTaxId('4715203964')).toBe(false);
    expect(isValidTaxId('12345678903')).toBe(false);
    expect(isValidTaxId('55501234786')).toBe(false);
  });
});

describe('taxIdDetector', () => {
  it('reports positions and score', () => {
    expect(taxIdDetector.find('IdNr 47152039646.')).toEqual([
      { type: 'TAX_ID', start: 5, end: 16, value: '47152039646', score: 0.85 },
    ]);
  });
  it('finds compact, space and slash forms', () => {
    expect(values('47152039646, 29 381 075 632 and 51/705/825/936')).toEqual([
      '47152039646',
      '29 381 075 632',
      '51/705/825/936',
    ]);
  });
  it('skips candidates with a wrong check digit or bad digit frequency', () => {
    expect(values('47152039647 29 381 075 631 12345678903')).toEqual([]);
  });
  it('ignores mixed separators, longer runs and glued words', () => {
    expect(values('47 152/039 646 471520396461 X47152039646 47152039646x')).toEqual([]);
  });
  it('does not let a phone-like prefix hide a grouped ID', () => {
    const scores = (text: string) => taxIdDetector.find(text).map((m) => [m.value, m.score]);
    expect(scores('+49 30 47 152 039 646')).toEqual([['47 152 039 646', 0.6]]);
    expect(scores('030 47 152 039 646')).toEqual([['47 152 039 646', 0.6]]);
    expect(scores('Stand 01.05 47 152 039 646')).toEqual([['47 152 039 646', 0.6]]);
  });
  it('still finds a grouped ID next to another digit group, with a lower score', () => {
    const scores = (text: string) => taxIdDetector.find(text).map((m) => [m.value, m.score]);
    expect(scores('47 152 039 646 7')).toEqual([['47 152 039 646', 0.6]]);
    expect(scores('9/47/152/039/646')).toEqual([['47/152/039/646', 0.6]]);
    expect(scores('Kind 2 47 152 039 646')).toEqual([['47 152 039 646', 0.6]]);
    expect(scores('IdNr 47 152 039 646')).toEqual([['47 152 039 646', 0.85]]);
  });
  it('accepts hyphens but not dots as group separators', () => {
    expect(values('47-152-039-646')).toEqual(['47-152-039-646']);
    expect(values('47.152.039.646 34.150.216.173 47-152-039 646')).toEqual([]);
  });
  it('finds a compact ID next to other numbers', () => {
    expect(values('Kind 1 47152039646')).toEqual(['47152039646']);
    expect(values('47152039646 2024')).toEqual(['47152039646']);
    expect(values('2/47152039646/3')).toEqual(['47152039646']);
  });
  it('accepts no-break spaces as group separators', () => {
    expect(values('29\u00A0381\u00A0075\u00A0632 and 64\u202F028\u202F193\u202F529')).toEqual([
      '29\u00A0381\u00A0075\u00A0632',
      '64\u202F028\u202F193\u202F529',
    ]);
    expect(values('29\u00A0381 075\u00A0632')).toEqual([]);
  });
  it('accepts thin space, tab, dashes and full-width slash/hyphen as separators', () => {
    for (const sep of [' ', '\t', '–', '‑', '／', '－']) {
      const id = ['47', '152', '039', '646'].join(sep);
      expect(values(`IdNr ${id}.`)).toEqual([id]);
    }
  });
  it('still wants one kind of separator per ID, and a valid check digit', () => {
    expect(values('47–152-039‑646 47 152 039 646 47\t152 039 646')).toEqual([]);
    expect(values('47–152–039–647')).toEqual([]);
  });
  it('lowers the score next to a digit group joined by a new separator too', () => {
    const scores = (text: string) => taxIdDetector.find(text).map((m) => [m.value, m.score]);
    expect(scores('7\t47\t152\t039\t646')).toEqual([['47\t152\t039\t646', 0.6]]);
  });
  it('accepts full-width digits and checks them like ASCII digits', () => {
    const fw = (s: string) => s.replace(/\d/g, (d) => String.fromCharCode(0xff10 + Number(d)));
    expect(values(fw('47152039646'))).toEqual([fw('47152039646')]);
    expect(values(fw('29 381 075 632'))).toEqual([fw('29 381 075 632')]);
    expect(values(fw('47152039647'))).toEqual([]);
    expect(values(fw('0') + fw('47152039646'))).toEqual([]);
  });
});

describe('TAX_ID hint words', () => {
  const scoreOf = (text: string, minScore = 0) =>
    detect(text, { minScore }).find((m) => m.type === 'TAX_ID')?.score;

  it('raise the score after Steuer-ID, IdNr, Identifikationsnummer and tax ID', () => {
    expect(scoreOf('Steuer-ID 47152039646')).toBeCloseTo(1);
    expect(scoreOf('IdNr. 47152039646')).toBeCloseTo(1);
    expect(scoreOf('Steuer-IdNr 47152039646')).toBeCloseTo(1);
    expect(scoreOf('Steueridentifikationsnummer: 47152039646')).toBeCloseTo(1);
    expect(scoreOf('Identifikationsnummer 47152039646')).toBeCloseTo(1);
    expect(scoreOf('tax ID 47152039646')).toBeCloseTo(1);
    expect(scoreOf('Nummer 47152039646')).toBeCloseTo(0.85);
  });

  it('lift a grouped ID next to another digit group back over minScore 0.7', () => {
    expect(scoreOf('Kind 2 47 152 039 646', 0.7)).toBeUndefined();
    expect(scoreOf('IdNr Kind 2 47 152 039 646', 0.7)).toBeCloseTo(0.8);
  });
});

describe('redact with TAX_ID', () => {
  it('round-trips a TAX_ID token', () => {
    const { text, mapping } = redact('Steuer-ID 29 381 075 632.');
    expect(text).toBe('Steuer-ID [TAX_ID_1].');
    expect(restore(text, mapping)).toBe('Steuer-ID 29 381 075 632.');
  });
});
