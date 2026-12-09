// Numbers here are fictional: US 555-01xx, Ofcom drama ranges for the UK, made-up sequences elsewhere.
import { describe, expect, it } from 'vitest';
import { isValidInternational, phoneDetector } from '../../src/detectors/phone.js';
import { detect, redact, restore } from '../../src/index.js';

const values = (text: string) => phoneDetector.find(text).map((m) => m.value);

describe('isValidInternational', () => {
  it('accepts known country codes with a plausible length', () => {
    expect(isValidInternational('12025550143')).toBe(true);
    expect(isValidInternational('442079460018')).toBe(true);
    expect(isValidInternational('49301234567')).toBe(true);
    expect(isValidInternational('4312345678')).toBe(true);
    expect(isValidInternational('41441234567')).toBe(true);
    expect(isValidInternational('33123456789')).toBe(true);
    expect(isValidInternational('3801234567')).toBe(true);
  });
  it('rejects unknown codes, leading zeros and wrong lengths', () => {
    expect(isValidInternational('9991234567')).toBe(false);
    expect(isValidInternational('0100')).toBe(false);
    expect(isValidInternational('1202555014')).toBe(false);
    expect(isValidInternational('11025550143')).toBe(false);
    expect(isValidInternational('4144123456')).toBe(false);
    expect(isValidInternational('490301234567')).toBe(false);
    expect(isValidInternational('49301234567890')).toBe(false);
    expect(isValidInternational('3312345')).toBe(false);
    expect(isValidInternational('3312345678901234')).toBe(false);
  });
});

describe('phoneDetector', () => {
  it('reports positions and scores', () => {
    expect(phoneDetector.find('Tel +49 30 1234567, 030 7654321')).toEqual([
      { type: 'PHONE', start: 4, end: 18, value: '+49 30 1234567', score: 0.75 },
      { type: 'PHONE', start: 20, end: 31, value: '030 7654321', score: 0.6 },
    ]);
  });
  it('finds international forms with +, 00, (0) and parentheses', () => {
    expect(
      values('+1 (555) 010-0199; 0049 30 1234567; +49 (0)89 1234 5678; +44-20-7946-0018'),
    ).toEqual(['+1 (555) 010-0199', '0049 30 1234567', '+49 (0)89 1234 5678', '+44-20-7946-0018']);
  });
  it('finds US national forms with one kind of separator', () => {
    expect(values('(202) 555-0143, (202)555-0143, 202-555-0143, 202.555.0143')).toEqual([
      '(202) 555-0143',
      '(202)555-0143',
      '202-555-0143',
      '202.555.0143',
    ]);
    expect(values('202-555.0143 202 555 0143 102-555-0143 (102) 555-0143')).toEqual([]);
  });
  it('finds DE, AT, CH and UK national forms only when grouped', () => {
    expect(values('030 1234567 / 030/1234567 / 01 2345678 / 044 123 45 67')).toEqual([
      '030 1234567',
      '030/1234567',
      '01 2345678',
      '044 123 45 67',
    ]);
    expect(values('(0113) 496 0555 and 07700 900123')).toEqual(['(0113) 496 0555', '07700 900123']);
    expect(values('0301234567 030 1234 030 1234567890123')).toEqual([]);
  });
  it('stays out of dates, times and longer digit runs', () => {
    expect(values('01.05.2024 05/01/2024 05-01-2024 10:30 +01:00 +0100')).toEqual([]);
    expect(values('DE00 1234 0044 0532 0130 00')).toEqual([]);
    expect(values('4000 0044 1234 5678')).toEqual([]);
    expect(values('4111 0123 4567 8901')).toEqual([]);
    expect(values('030 1234567 9')).toEqual(['030 1234567 9']);
  });
  it('does not let a one or two digit neighbour hide a number', () => {
    expect(values('9 030 1234567')).toEqual(['030 1234567']);
    expect(values('Tel 030 1234567 / 2')).toEqual(['030 1234567']);
    expect(values('Tel 030 1234567 / 12')).toEqual(['030 1234567']);
    expect(values('030 1234567 98765')).toEqual(['030 1234567']);
    expect(values('Durchwahl 030 1234567 4711')).toEqual(['030 1234567']);
    expect(values('030 123 4567 0123456')).toEqual([]);
  });
  it('does not let a longer neighbour hide a number unless the run is card, IBAN or date shaped', () => {
    expect(values('4711 +49 171 1234567')).toEqual(['+49 171 1234567']);
    expect(values('Zimmer 214 030 1234567')).toEqual(['030 1234567']);
    expect(values('Raum 214 030 1234567')).toEqual(['030 1234567']);
    expect(values('10482 0171 2345678')).toEqual(['0171 2345678']);
    expect(values('Rückruf +49 171 1234567 123456')).toEqual(['+49 171 1234567']);
    expect(values('4111 0123 4567 8901 and DE00 1234 0044 0532 0130 00')).toEqual([]);
    expect(values('am 05-01-2024 10:30')).toEqual([]);
  });
  it('leaves the tail of a valid tax ID alone, so TAX_ID keeps its exact span', () => {
    expect(values('IdNr 29 381 075 632 2024')).toEqual([]);
    expect(detect('IdNr 29 381 075 632 2024').map((m) => [m.type, m.value])).toEqual([
      ['TAX_ID', '29 381 075 632'],
    ]);
  });
  it('needs grouping for 00 numbers, like for national ones', () => {
    expect(values('0020123456 004930123456 0033123456789 0049301234567 1')).toEqual([]);
    expect(values('0049 301234567, 0033 123456789')).toEqual(['0049 301234567', '0033 123456789']);
  });
  it('trims a greedy candidate back to the last plausible group', () => {
    expect(values('Ruf +49 171 1234567 18 Uhr')).toEqual(['+49 171 1234567']);
    expect(values('030 1234567 0171 2345678')).toEqual(['030 1234567', '0171 2345678']);
    expect(values('+44 20 7946 0018 +44 20 7946 0999')).toEqual([
      '+44 20 7946 0018',
      '+44 20 7946 0999',
    ]);
    expect(values('+49 30 1234 5678 9999 99')).toEqual([]);
  });
  it('stays out of glued words and file names', () => {
    expect(values('v030 1234567 scan_030 1234567 x+49 30 1234567 030 1234567x')).toEqual([]);
  });
  it('skips numbers right after an order or invoice label', () => {
    expect(values('Order 0123 4567890')).toEqual([]);
    expect(values('Bestellnummer: 030 1234567')).toEqual([]);
    expect(values('Invoice no. 312-555-0187')).toEqual([]);
    expect(values('Rechnungs-Nr. 030 1234567')).toEqual([]);
    expect(values('Kunden-ID 030 1234567, Ticket no. 0171 2345678')).toEqual([]);
    expect(values('Order shipped, call 030 1234567')).toEqual(['030 1234567']);
  });
  it('still finds numbers after hotline labels that share a stem with an order label', () => {
    expect(values('Kundenservice 030 1234567')).toEqual(['030 1234567']);
    expect(values('Bestellhotline: 030 1234567')).toEqual(['030 1234567']);
    expect(values('Kundendienst 0800 1234567')).toEqual(['0800 1234567']);
    expect(values('Auftragsannahme 030 1234567')).toEqual(['030 1234567']);
    expect(values('Auftraggeber: 030 1234567, Ticket-Hotline 030 7654321')).toEqual([
      '030 1234567',
      '030 7654321',
    ]);
  });
  it('never applies the order label to + numbers, but to zero-padded 00 ones', () => {
    expect(values('Rechnungs-Nr. +49 30 1234567')).toEqual(['+49 30 1234567']);
    expect(values('Kundenservice: +49 30 1234567')).toEqual(['+49 30 1234567']);
    expect(values('Bestellnummer 0049 30 1234567')).toEqual([]);
    expect(values('Kundenservice: 0049 30 1234567')).toEqual(['0049 30 1234567']);
  });
  it('keeps sentence punctuation outside', () => {
    expect(values('Call +49 30 1234567. Or 020 7946 0321, ok?')).toEqual([
      '+49 30 1234567',
      '020 7946 0321',
    ]);
  });
  it('accepts no-break spaces as separators', () => {
    expect(values('+44 20 7946 0999')).toEqual(['+44 20 7946 0999']);
  });
});

describe('PHONE with detect and redact', () => {
  it('raises the score after a hint word', () => {
    const scoreOf = (text: string) => detect(text).find((m) => m.type === 'PHONE')?.score;
    expect(scoreOf('Tel. 030 1234567')).toBeCloseTo(0.8);
    expect(scoreOf('Telefon: +49 30 1234567')).toBeCloseTo(0.95);
    expect(scoreOf('Nummer 030 1234567')).toBeCloseTo(0.6);
  });
  it('lets a valid tax ID win when the phone would be too long', () => {
    expect(detect('Telefon +49 30 47 152 039 646').map((m) => [m.type, m.value])).toEqual([
      ['TAX_ID', '47 152 039 646'],
    ]);
  });
  it('round-trips a PHONE token', () => {
    const { text, mapping } = redact('Call +1 (202) 555-0143 now.');
    expect(text).toBe('Call [PHONE_1] now.');
    expect(restore(text, mapping)).toBe('Call +1 (202) 555-0143 now.');
  });
});
