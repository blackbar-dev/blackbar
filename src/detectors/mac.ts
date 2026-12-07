import type { Detector, Match } from '../core/types.js';

// Six hex pairs with ONE kind of separator (backreference \1 rules out "00:1a-2b:…").
// The lookarounds refuse longer runs ("aa:bb:…:ff:00", IPv6), glued words ("img_de-ad-…")
// and file names ("logo-ab-cd-ef-12-34-56.svg"), but allow a trailing sentence period and a
// label such as "mac:", "hwaddr:" or "device-". Only a standalone hex pair before a colon
// counts as a longer run. A dash label needs two or more word characters with at least one
// that is not hex: otherwise "ab-cd-ef-12-34-56-78" would match from its second pair. A label
// whose last "_" part is a hex pair ("img_de-") belongs to the run and is refused too. A period
// ends the MAC unless two to four lower-case letters follow (file extension), so
// "5e.Next line" is still a MAC. The tail of a compressed IPv6 ("fe80::1a:2b:3c:4d:5e:6f")
// still matches here; the longer IP match wins the overlap in detect(), and corpus case
// mac-015 guards that.
const PAIRS =
  /(?<!\w|(?<!\w)[0-9A-Fa-f]{2}:)(?:(?<!\w-)|(?<=(?<!\w)(?=\w*[G-Zg-z_])\w{2,}-)(?<!_[0-9A-Fa-f]{2}-))[0-9A-Fa-f]{2}([:-])[0-9A-Fa-f]{2}(?:\1[0-9A-Fa-f]{2}){4}(?!\w|[:-]\w|\.[a-z]{2,4}\b)/g;

// Dotted three-group form used by network gear ("001a.2b3c.4d5e").
const DOTTED = /(?<![\w.])[0-9A-Fa-f]{4}(?:\.[0-9A-Fa-f]{4}){2}(?!\w|\.\w)/g;

// Structure only (hex pairs, one kind of separator), no checksum. Hex dumps and hash fragments
// can take the same shape, so the lowest built-in score, like IP.
const SCORE = 0.7;

/** All-zero and broadcast addresses identify no device, so they are not personal data. */
export function isUsableMac(value: string): boolean {
  const hex = value.replace(/[:.-]/g, '').toLowerCase();
  return hex !== '000000000000' && hex !== 'ffffffffffff';
}

/**
 * Dash groups that read as date plus time ("26-12-07-10-30-00": yy-mm-dd or dd-mm-yy, then
 * hh-mm-ss) are far more often a timestamp than a MAC. Only real ranges count, so a digit-only
 * MAC such as "00-11-22-33-44-55" (hour 33) is still found. The colon form is never skipped:
 * times have three groups, not six.
 */
function isDashTimestamp(value: string): boolean {
  if (!/^[\d-]+$/.test(value)) return false;
  const [a = 0, month = 0, b = 0, hour = 0, minute = 0, second = 0] = value.split('-').map(Number);
  const isDay = (d: number): boolean => d >= 1 && d <= 31;
  return (
    month >= 1 &&
    month <= 12 &&
    (isDay(a) || isDay(b)) &&
    hour <= 23 &&
    minute <= 59 &&
    second <= 59
  );
}

export const macDetector: Detector = {
  type: 'MAC',
  hints: [
    'MAC',
    'MAC-Adresse',
    'MAC address',
    'Hardware-Adresse',
    'hardware address',
    'Gerät',
    'device',
  ],
  find(text: string): Match[] {
    const matches: Match[] = [];
    for (const m of text.matchAll(PAIRS)) {
      if (!isUsableMac(m[0]) || (m[1] === '-' && isDashTimestamp(m[0]))) continue;
      matches.push({
        type: 'MAC',
        start: m.index,
        end: m.index + m[0].length,
        value: m[0],
        score: SCORE,
      });
    }
    for (const m of text.matchAll(DOTTED)) {
      // Digits only ("2026.1121.0930") is far more often a build number or date than a MAC.
      if (!isUsableMac(m[0]) || /^[\d.]+$/.test(m[0])) continue;
      matches.push({
        type: 'MAC',
        start: m.index,
        end: m.index + m[0].length,
        value: m[0],
        score: SCORE,
      });
    }
    return matches.sort((a, b) => a.start - b.start);
  },
};
