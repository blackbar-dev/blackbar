import type { Detector, Match } from '../core/types.js';
import { cardDetector } from './card.js';
import { ibanDetector } from './iban.js';
import { taxIdDetector } from './tax-id.js';

// Three shapes, tried at the same position:
// - international: "+" or "00", then digit groups split by one separator each, optionally one
//   group in parentheses ("+1 (555) 010-0199", "+49 (0)89 1234 5678"). Country code and length
//   are checked afterwards, so the regex can stay loose. "00" needs a separator right after the
//   country code: zero-padded IDs ("0020123456", "004930123456") look exactly like a compact
//   "00" number, only "+" makes a compact one believable ("+4930123456").
// - US national: "(555) 010-0199" or 3-3-4 with ONE kind of separator (backreference). The area
//   code cannot start with 0 or 1 in the NANP, which also keeps "010-..." out of this branch.
// - trunk-0 national (DE, AT, CH, UK): a 2-5 digit area code starting with 0, then a separator.
//   The separator is required: a bare "0301234567" looks like any other number.
// No branch may touch a letter, digit, underscore or "+" on either side.
// The group counts are capped: more groups can never pass the length check, and the cap keeps a
// candidate short, so trimming it back (see `plausibleLength`) and rescanning stay linear.
const SEP = '[ \\u00A0.\\-/]';
const GROUP = `(?:(?:${SEP}|${SEP}?\\(\\d{1,5}\\)${SEP}?)\\d{1,15})`;
const INTL = `\\+\\d{1,15}${GROUP}{0,15}|00\\d{1,3}${GROUP}{1,15}`;
const US = `\\([2-9]\\d{2}\\) ?\\d{3}[-. ]\\d{4}|[2-9]\\d{2}(?<usSep>[-.])\\d{3}\\k<usSep>\\d{4}`;
const NATIONAL = `(?:\\(0[1-9]\\d{0,3}\\) ?|0[1-9]\\d{0,3}[ \\u00A0/\\-])\\d{2,8}(?:[ \\u00A0\\-]\\d{1,8}){0,10}`;
const CANDIDATE = `(?<![\\w+])(?:(?<intl>${INTL})|(?<us>${US})|(?<national>${NATIONAL}))(?!\\w)`;

// Where a prefix of a candidate may end: after a digit, right before a separator or "(".
const GROUP_END = /\d(?=[  .\-/(])/g;

// A national or "00" match can be the tail of a longer number. In front, a neighbour alone is
// no proof: a room, a postcode or an ID column ("Raum 214 030 1234567") stands there just as
// often, and skipping would leak the number. So the digit groups in front plus the match must
// have the shape of something else: an IBAN ("DE00 1234 0044 0532 0130 00", even with a wrong
// checksum) or a card (4-digit groups, 13-19 digits, even without Luhn), or a valid card, IBAN
// or tax ID must run into it ("29 381 075 632 2024"). That last one matters: the core merges
// partial overlaps, so a phone on the tail would stretch the tax ID over "2024". Behind, what is left after trimming is mostly
// an extension or a time ("030 1234567 4711", "+49 171 1234567 18 Uhr"), so only a long group
// counts, and not when it is a phone number of its own ("030 1234567 0171 2345678").
// Digits glued on with ".", "-" or "/" and no space ("202-555.0143 202", "…555-0143") are one
// token with the match, so they still count on both sides.
// "+" numbers are never skipped: a "+" cannot sit inside a card, an IBAN or a date.
// Tokens are "letters, then digits", so the regex has only one way to split them.
const GLUED_BEFORE = /\d[.\-/]$/;
const GLUED_AFTER = /^[.\-/]\d/;
const RUN_BEFORE = /(?:[A-Za-z]{0,2}\d+[  .\-/]){1,10}$/;
const IBAN_SHAPE = /^[A-Z]{2}\d{2}[  ]/;
const CARD_SHAPE = /^\d{4}(?:[  -]\d{4}){2,3}(?:[  -]\d{1,4})?$/;
const NEIGHBOUR_AFTER = /^[  .\-/](\d+)/;
const NEIGHBOUR_AFTER_MIN = 6;
const NEIGHBOUR_WINDOW = 40;
// "05-01-2024 10" is a well-formed DE trunk number on paper; a day-month-year inside it says
// otherwise.
const DATE_SHAPE = /(?<!\d)\d{1,2}([.\-/])\d{1,2}\1\d{4}(?!\d)/;

// Order and invoice numbers often look like national phone numbers. Only a label right in front
// counts, so "Order shipped, call 030 1234567" is still found. The German stems and the bare
// "ticket"/"tracking" need a number word, because "Kundenservice", "Bestellhotline" or
// "Ticket-Hotline" are exactly where phone numbers stand. Never used for "+" numbers: an order
// number does not start with "+", but a zero-padded one can start with "0049".
const ORDER_LABEL =
  /(?<![\p{L}\p{N}])(?:(?:order|invoice|ref(?:erence)?)(?:[\s.#:-]*(?:nr|no|number|nummer|id)\.?)?|(?:ticket|tracking|bestell|auftrags?|rechnungs?|kunden|artikel|vorgangs?)[\s.-]?(?:nr|no|number|nummer|id)\.?)[\s.#:-]*$/iu;
const LABEL_WINDOW = 40;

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

type Kind = 'intl' | 'us' | 'national';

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

function isPlausible(value: string, kind: Kind): boolean {
  if (kind === 'intl') {
    const digits = value.replace('(0)', '').replace(/\D/g, '');
    return isValidInternational(value.startsWith('00') ? digits.slice(2) : digits);
  }
  if (kind === 'national') {
    const n = value.replace(/\D/g, '').length;
    return n >= NATIONAL_MIN && n <= NATIONAL_MAX;
  }
  return true; // US: the regex already fixed the 3-3-4 shape
}

/**
 * Length of the longest plausible prefix that ends after a digit group, 0 if none. The regex is
 * greedy, so "+49 171 1234567 18 Uhr" or two numbers in a row ("030 1234567 0171 2345678") come
 * in as one candidate that is too long; throwing it away whole would leak the phone number.
 */
function plausibleLength(value: string, kind: Kind): number {
  if (isPlausible(value, kind)) return value.length;
  const ends = [...value.matchAll(GROUP_END)].map((g) => g.index + 1).reverse();
  // One extra group is an extension or a time. More than one is only fine when they are a phone
  // number of their own; otherwise the whole thing is one long number ("+49 30 1234 5678 9999 99").
  const end =
    ends.find(
      (e, dropped) =>
        isPlausible(value.slice(0, e), kind) && (dropped === 0 || phoneLengthAt(value, e + 1) > 0),
    ) ?? 0;
  // A valid tax ID across the cut is the better reading ("+49 30 47 152 039 646"): leave the
  // span to TAX_ID instead of claiming half of it.
  const crossesTaxId = taxIdDetector.find(value).some((t) => t.start < end && t.end > end);
  return crossesTaxId ? 0 : end;
}

function kindOf(groups: Record<string, string | undefined>): Kind {
  if (groups.intl !== undefined) return 'intl';
  return groups.us !== undefined ? 'us' : 'national';
}

/** Length of the phone number starting exactly at `at`, 0 if there is none. */
function phoneLengthAt(text: string, at: number): number {
  const re = new RegExp(CANDIDATE, 'y');
  re.lastIndex = at;
  const m = re.exec(text);
  return m ? plausibleLength(m[0], kindOf(m.groups ?? {})) : 0;
}

const VALIDATED_NEIGHBOURS = [cardDetector, ibanDetector, taxIdDetector];

/** Does a validated number start in front of `cut` and end after it? */
function claimedAcross(run: string, cut: number): boolean {
  return VALIDATED_NEIGHBOURS.some((d) => d.find(run).some((t) => t.start < cut && t.end > cut));
}

function isInsideLongNumber(text: string, start: number, end: number): boolean {
  const value = text.slice(start, end);
  if (value.startsWith('+')) return false;
  if (DATE_SHAPE.test(value)) return true;
  if (GLUED_BEFORE.test(text.slice(Math.max(0, start - 2), start))) return true;
  if (GLUED_AFTER.test(text.slice(end, end + 2))) return true;
  const windowStart = Math.max(0, start - NEIGHBOUR_WINDOW);
  const before = RUN_BEFORE.exec(text.slice(windowStart, start));
  // A run cut in half by the window is not judged by its shape; better to redact than to guess.
  const runStart = windowStart + (before?.index ?? 0);
  const whole = runStart === 0 || !/[A-Za-z\d]/.test(text.charAt(runStart - 1));
  const run = `${before?.[0] ?? ''}${value}`;
  if (before && whole && (IBAN_SHAPE.test(run) || CARD_SHAPE.test(run))) return true;
  if (before && claimedAcross(run, before[0].length)) return true;
  const after = NEIGHBOUR_AFTER.exec(text.slice(end, end + NEIGHBOUR_WINDOW));
  return !!after?.[1] && after[1].length >= NEIGHBOUR_AFTER_MIN && !phoneLengthAt(text, end + 1);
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
    // A fresh regex per call: lastIndex is moved back after a trimmed candidate, so the rest of
    // the run gets its own chance.
    const re = new RegExp(CANDIDATE, 'g');
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const start = m.index;
      const kind = kindOf(m.groups ?? {});
      const length = plausibleLength(m[0], kind);
      if (length === 0) continue;
      const end = start + length;
      re.lastIndex = end;
      const before = text.slice(Math.max(0, start - LABEL_WINDOW), start);
      if (
        isInsideLongNumber(text, start, end) ||
        (!m[0].startsWith('+') && ORDER_LABEL.test(before))
      ) {
        continue;
      }
      matches.push({
        type: 'PHONE',
        start,
        end,
        value: text.slice(start, end),
        score: kind === 'intl' ? SCORE : NATIONAL_SCORE,
      });
    }
    return matches;
  },
};
