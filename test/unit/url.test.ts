import { describe, expect, it } from 'vitest';
import { hasKnownTld, urlDetector } from '../../src/detectors/url.js';
import { detect } from '../../src/index.js';

const values = (text: string) => urlDetector.find(text).map((m) => m.value);

describe('hasKnownTld', () => {
  it('accepts hosts with a listed TLD, any case', () => {
    expect(hasKnownTld('example.com')).toBe(true);
    expect(hasKnownTld('WWW.EXAMPLE.ORG')).toBe(true);
  });
  it('rejects unknown TLDs, bare names, IPs and bad labels', () => {
    expect(hasKnownTld('example.notatld')).toBe(false);
    expect(hasKnownTld('localhost')).toBe(false);
    expect(hasKnownTld('192.0.2.1')).toBe(false);
    expect(hasKnownTld('-bad.example.com')).toBe(false);
    expect(hasKnownTld('a..example.com')).toBe(false);
    expect(hasKnownTld('')).toBe(false);
  });
});

describe('urlDetector', () => {
  it('reports positions', () => {
    expect(urlDetector.find('at https://example.com/x.')).toEqual([
      { type: 'URL', start: 3, end: 24, value: 'https://example.com/x', score: 0.8 },
    ]);
  });
  it('gives every form the same pattern-plus-TLD score', () => {
    const scores = urlDetector.find('https://example.com ftp://example.net www.example.de');
    expect(scores.map((m) => m.score)).toEqual([0.8, 0.8, 0.8]);
  });
  it('accepts http, https, ftp and www.', () => {
    expect(
      values('http://example.com https://example.org ftp://example.net www.example.de'),
    ).toEqual(['http://example.com', 'https://example.org', 'ftp://example.net', 'www.example.de']);
  });
  it('strips sentence punctuation but keeps balanced brackets', () => {
    expect(values('(see https://example.com/a_(b))')).toEqual(['https://example.com/a_(b)']);
    expect(values('[https://example.com/x]')).toEqual(['https://example.com/x']);
    expect(values('https://example.com/q?a[0]=1')).toEqual(['https://example.com/q?a[0]=1']);
    expect(values('"https://example.com/x";')).toEqual(['https://example.com/x']);
  });
  it('trims mixed punctuation and brackets in one pass', () => {
    expect(values('((https://example.com/a_(b)).)')).toEqual(['https://example.com/a_(b)']);
    expect(values('[x https://example.com/y].]),')).toEqual(['https://example.com/y']);
    expect(values('https://example.com/(a]')).toEqual(['https://example.com/(a']);
  });
  it('trims a long run of closing brackets in linear time', () => {
    // Hostile input: recounting brackets per stripped ")" used to make this quadratic.
    const text = `https://example.com/${')'.repeat(200_000)}${']'.repeat(200_000)}.`;
    const started = performance.now();
    expect(values(text)).toEqual(['https://example.com/']);
    expect(performance.now() - started).toBeLessThan(1000);
  });
  it('handles userinfo and ports in the host part', () => {
    expect(values('https://anna@example.com:8443/')).toEqual(['https://anna@example.com:8443/']);
    expect(values('https://example.com:abc/')).toEqual([]);
  });
  it('ignores bare schemes, unknown TLDs, IP hosts and glued prefixes', () => {
    expect(values('https:// www. http://localhost http://192.0.2.1/ xhttps://example.com')).toEqual(
      [],
    );
    expect(values('awww.example.com anna@www.example.com')).toEqual([]);
  });
  it('finds scheme URLs glued to a dot, dash or slash, but not www. ones', () => {
    expect(
      values('Done.https://example.com/a --http://example.org/b /ftp://example.net/c'),
    ).toEqual(['https://example.com/a', 'http://example.org/b', 'ftp://example.net/c']);
    expect(values('Done.www.example.com x-www.example.org /www.example.net')).toEqual([]);
  });
  it('accepts any valid host after a scheme, with a lower score', () => {
    expect(urlDetector.find('https://example.social/u/anna')).toEqual([
      { type: 'URL', start: 0, end: 29, value: 'https://example.social/u/anna', score: 0.7 },
    ]);
    expect(values('https://bücher.example/x https://xn--bcher-kva.example/y')).toEqual([
      'https://bücher.example/x',
      'https://xn--bcher-kva.example/y',
    ]);
  });
  it('keeps the TLD list for www. and still refuses bare names and IPs after a scheme', () => {
    expect(values('www.example.social www.archive.zip www.clip.mov')).toEqual([]);
    expect(
      values('https://intranet/ https://192.0.2.300/ https://a.1b/ https://-x.example/'),
    ).toEqual([]);
  });
  it('wins over an e-mail address inside it', () => {
    expect(detect('go https://example.com/?to=anna@example.com now')).toEqual([
      {
        type: 'URL',
        start: 3,
        end: 43,
        value: 'https://example.com/?to=anna@example.com',
        score: 0.8,
      },
    ]);
  });
});
