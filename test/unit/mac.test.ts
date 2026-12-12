import { describe, expect, it } from 'vitest';
import { isUsableMac, macDetector } from '../../src/detectors/mac.js';

const values = (text: string) => macDetector.find(text).map((m) => m.value);

describe('isUsableMac', () => {
  it('rejects all-zero and broadcast in every notation', () => {
    expect(isUsableMac('00:00:00:00:00:00')).toBe(false);
    expect(isUsableMac('FF-FF-FF-FF-FF-FF')).toBe(false);
    expect(isUsableMac('ffff.ffff.ffff')).toBe(false);
    expect(isUsableMac('0000.0000.0000')).toBe(false);
  });
  it('accepts ordinary addresses', () => {
    expect(isUsableMac('00:1a:2b:3c:4d:5e')).toBe(true);
    expect(isUsableMac('001a.2b3c.4d5e')).toBe(true);
  });
});

describe('macDetector', () => {
  it('reports positions', () => {
    expect(macDetector.find('mac 00:1a:2b:3c:4d:5e.')).toEqual([
      { type: 'MAC', start: 4, end: 21, value: '00:1a:2b:3c:4d:5e', score: 0.7 },
    ]);
  });
  it('gives colon, dash and dotted forms the same structure-only score', () => {
    const matches = macDetector.find('00:1a:2b:3c:4d:5e 00-1a-2b-3c-4d-5e 001a.2b3c.4d5e');
    expect(matches.map((m) => m.score)).toEqual([0.7, 0.7, 0.7]);
  });
  it('finds colon, dash and dotted forms', () => {
    expect(values('00:1A:2B:3C:4D:5E 00-1a-2b-3c-4d-5e 001a.2b3c.4d5e')).toEqual([
      '00:1A:2B:3C:4D:5E',
      '00-1a-2b-3c-4d-5e',
      '001a.2b3c.4d5e',
    ]);
  });
  it('ignores times, versions, mixed separators and longer runs', () => {
    expect(values('12:34:56 1.2.3.4.5.6 00:1a-2b:3c-4d:5e aa:bb:cc:dd:ee:ff:00')).toEqual([]);
    expect(values('x-aa-bb-cc-dd-ee-ff aa-bb-cc-dd-ee-ff-x 001a.2b3c.4d5e.6f7a')).toEqual([]);
  });
  it('ignores dotted groups made only of digits (build numbers, dates)', () => {
    expect(values('2026.1121.0930')).toEqual([]);
  });
  it('finds a dash MAC glued to a word label', () => {
    expect(
      values('device-00-1a-2b-3c-4d-5e eth0-ac-de-48-00-11-22 my_host-00-1a-2b-3c-4d-5e'),
    ).toEqual(['00-1a-2b-3c-4d-5e', 'ac-de-48-00-11-22', '00-1a-2b-3c-4d-5e']);
  });
  it('still refuses hex-only prefixes, longer runs and file names', () => {
    expect(values('ab-cd-ef-12-34-56-78 cafe-00-1a-2b-3c-4d-5e x-00-1a-2b-3c-4d-5e')).toEqual([]);
    expect(values('logo-ab-cd-ef-12-34-56.svg 00:1a:2b:3c:4d:5e.txt')).toEqual([]);
    // "img_de" ends in a hex pair, so it is part of the 7-pair run, not a label.
    expect(values('img_de-ad-be-ef-00-11-22 dev_ab-00-1a-2b-3c-4d-5e')).toEqual([]);
  });
  it('keeps a MAC before a glued sentence period', () => {
    expect(values('MAC 00:1a:2b:3c:4d:5e.Next 00-1a-2b-3c-4d-5e.')).toEqual([
      '00:1a:2b:3c:4d:5e',
      '00-1a-2b-3c-4d-5e',
    ]);
  });
  it('ignores dash groups that read as date plus time (timestamps)', () => {
    expect(values('26-12-07-10-30-00 backup-26-12-07-10-30-00 07-12-26-23-59-59')).toEqual([]);
    expect(values('00:11:22:33:44:55')).toEqual(['00:11:22:33:44:55']);
  });
  it('keeps digit-only dash MACs that are no valid date/time on purpose', () => {
    // ipconfig prints this shape; hour 33 / month 00 rule out a timestamp.
    expect(values('00-11-22-33-44-55 26-00-07-10-30-00')).toEqual([
      '00-11-22-33-44-55',
      '26-00-07-10-30-00',
    ]);
  });
  it('skips broadcast and all-zero matches in running text', () => {
    expect(values('ff:ff:ff:ff:ff:ff 00-00-00-00-00-00 0000.0000.0000')).toEqual([]);
  });
});
