import type { Detector, Match } from '../core/types.js';

// Three shapes, tried at the same position:
// - international: "+" or "00", then digit groups split by one separator each, optionally one
//   group in parentheses ("+1 (555) 010-0199", "+49 (0)89 1234 5678"). Country code and length
//   are checked afterwards, so the regex can stay loose.
// - US national: "(555) 010-0199" or 3-3-4 with ONE kind of separator (backreference). The area
//   code cannot start with 0 or 1 in the NANP, which also keeps "010-..." out of this branch.
// - trunk-0 national (DE, AT, CH, UK): a 2-5 digit area code starting with 0, then a separator.
//   The separator is required: a bare "0301234567" looks like any other number.
// No branch may touch a letter, digit, underscore or "+" on either side.
const SEP = '[ \\u00A0.\\-/]';
const INTL = `(?:\\+|00)\\d{1,15}(?:(?:${SEP}|${SEP}?\\(\\d{1,5}\\)${SEP}?)\\d{1,15})*`;
const US = `\\([2-9]\\d{2}\\) ?\\d{3}[-. ]\\d{4}|[2-9]\\d{2}(?<usSep>[-.])\\d{3}\\k<usSep>\\d{4}`;
const NATIONAL = `(?:\\(0[1-9]\\d{0,3}\\) ?|0[1-9]\\d{0,3}[ \\u00A0/\\-])\\d{2,8}(?:[ \\u00A0\\-]\\d{1,8})*`;
const CANDIDATE = new RegExp(
  `(?<![\\w+])(?:(?<intl>${INTL})|(?<us>${US})|(?<national>${NATIONAL}))(?!\\w)`,
  'g',
);

// A digit group right before or after the candidate ("4000 0044 1234 5678", the tail of an
// IBAN, "05/01/2024"): the candidate is part of a longer number, not a phone number.
const NEIGHBOUR_BEFORE = /\d[  .\-/]$/;
const NEIGHBOUR_AFTER = /^[  .\-/]\d/;
// Order and invoice numbers often look like national phone numbers. Only a label right in front
// counts, so "Order shipped, call 030 1234567" is still found.
const ORDER_LABEL =
  /(?<![\p{L}\p{N}])(?:order|invoice|ref(?:erence)?|ticket|tracking|bestell\p{L}*|auftrag\p{L}*|rechnung\p{L}*|kunden\p{L}*|artikel\p{L}*|vorgang\p{L}*)(?:[\s.#:-]*(?:nr|no|number|nummer|id)\.?)?[\s.#:-]*$/iu;

// E.164 country codes in use (ITU-T E.164 list). The set is prefix-free, so the first match is
// the only one. Unknown codes are what keeps "+999 …" and "+01:00" out.
const COUNTRY_CODE =
  /^(?:1|7|2[07]|3[0-469]|4[013-9]|5[1-8]|6[0-6]|8[1246]|9[0-58]|21[12368]|2[2-6]\d|29[01789]|35\d|37\d|38[0-35-79]|42[013]|50\d|59\d|67[02-9]|68[0-35-9]|69[0-2]|80[08]|85[02356]|87[08]|88[0-368]|96[0-8]|97[0-79]|99[2-68])/;

// Length of the national significant number for the countries the issue cares about. DE stops
// at 11 so "+49 30 47 152 039 646" stays a tax ID; others fall back to the E.164 bounds below.
const NSN_LENGTH: Readonly<Record<string, readonly [number, number]>> = {
  '1': [10, 10],
  '41': [9, 9],
  '43': [6, 13],
  '44': [9, 10],
  '49': [6, 11],
};
const MIN_DIGITS = 8;
const MAX_DIGITS = 15; // E.164
const NATIONAL_MIN = 9; // "01 2345678", Vienna
const NATIONAL_MAX = 12; // "0151 12345678", DE mobile

// Country code plus length is a structure check, not a checksum: a step below IP and MAC would
// undersell it, so 0.75. National forms have no country code to check, so lower.
const SCORE = 0.75;
const NATIONAL_SCORE = 0.6;

/** Country code plus number without "+"/"00": known E.164 code and a plausible length for it. */
export function isValidInternational(digits: string): boolean {
  const cc = COUNTRY_CODE.exec(digits)?.[0];
  if (!cc || digits.length > MAX_DIGITS) return false;
  const nsn = digits.slice(cc.length);
  const range = NSN_LENGTH[cc];
  if (!range) return digits.length >= MIN_DIGITS;
  // A trunk 0 after the country code is only allowed as "(0)", which the caller drops.
  if (nsn.startsWith('0') || (cc === '1' && !/^[2-9]/.test(nsn))) return false;
  return nsn.length >= range[0] && nsn.length <= range[1];
}

function isPlausible(groups: Record<string, string | undefined>): boolean {
  if (groups.intl !== undefined) {
    const digits = groups.intl.replace('(0)', '').replace(/\D/g, '');
    return isValidInternational(groups.intl.startsWith('00') ? digits.slice(2) : digits);
  }
  if (groups.national !== undefined) {
    const n = groups.national.replace(/\D/g, '').length;
    return n >= NATIONAL_MIN && n <= NATIONAL_MAX;
  }
  return true; // US: the regex already fixed the 3-3-4 shape
}

export const phoneDetector: Detector = {
  type: 'PHONE',
  hints: [
    'Tel',
    'Telefon',
    'Telefonnummer',
    'Rufnummer',
    'Handy',
    'Mobil',
    'Fax',
    'phone',
    'mobile',
    'call',
  ],
  find(text: string): Match[] {
    const matches: Match[] = [];
    for (const m of text.matchAll(CANDIDATE)) {
      const start = m.index;
      const end = start + m[0].length;
      const before = text.slice(Math.max(0, start - 40), start);
      if (
        !m.groups ||
        !isPlausible(m.groups) ||
        NEIGHBOUR_BEFORE.test(before) ||
        NEIGHBOUR_AFTER.test(text.slice(end, end + 2)) ||
        ORDER_LABEL.test(before)
      ) {
        continue;
      }
      matches.push({
        type: 'PHONE',
        start,
        end,
        value: m[0],
        score: m.groups.intl === undefined ? NATIONAL_SCORE : SCORE,
      });
    }
    return matches;
  },
};
