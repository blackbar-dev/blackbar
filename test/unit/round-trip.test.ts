import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type DetectOptions, redact, restore } from '../../src/index.js';

interface CorpusCase {
  id: string;
  text: string;
  options?: DetectOptions;
}

const dir = new URL('../corpus/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

// restore(redact(x)) must give back x exactly, with the defaults and with each case's own options.
describe('round trip over the corpus', () => {
  it('reads every corpus file', () => {
    expect(files.length).toBeGreaterThan(0);
  });
  for (const file of files) {
    const cases: CorpusCase[] = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
    for (const c of cases) {
      it(`${c.id} restores byte for byte`, () => {
        for (const options of [{}, c.options ?? {}]) {
          const { text, mapping } = redact(c.text, options);
          expect(restore(text, mapping)).toBe(c.text);
        }
      });
    }
  }
});

describe('round trip edge cases', () => {
  const roundTrip = (input: string) => {
    const result = redact(input);
    expect(restore(result.text, result.mapping)).toBe(input);
    return result;
  };

  it('keeps a token-shaped text that was in the input', () => {
    const result = roundTrip('Template [EMAIL_1] filled in for anna@example.com.');
    expect(result.text).toBe('Template [EMAIL_1] filled in for [EMAIL_2].');
  });

  it('skips every taken number, not only the first', () => {
    const result = roundTrip('[IBAN_1] [IBAN_2] DE89370400440532013000');
    expect(result.text).toBe('[IBAN_1] [IBAN_2] [IBAN_3]');
  });

  it('restores a repeated value to every place', () => {
    const result = roundTrip('a@example.com, a@example.com and a@example.com');
    expect(result.text).toBe('[EMAIL_1], [EMAIL_1] and [EMAIL_1]');
  });

  it('restores matches that touch with no gap', () => {
    roundTrip('192.0.2.1,a@example.com');
  });
});
