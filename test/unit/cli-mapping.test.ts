import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { CliError, EXIT_USAGE, loadMapping } from '../../cli/mapping.js';

const dir = mkdtempSync(join(tmpdir(), 'blackbar-cli-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function file(name: string, content: string): string {
  const path = join(dir, name);
  writeFileSync(path, content);
  return path;
}

function errorOf(path: string): CliError {
  try {
    loadMapping(path);
  } catch (error) {
    if (error instanceof CliError) return error;
    throw error;
  }
  throw new Error('expected loadMapping to throw');
}

describe('loadMapping', () => {
  it('loads a mapping written by redact', () => {
    const path = file('ok.json', '{\n  "[EMAIL_1]": "anna@example.com"\n}\n');
    expect(loadMapping(path)).toEqual({ '[EMAIL_1]': 'anna@example.com' });
  });

  it('accepts an empty mapping', () => {
    expect(loadMapping(file('empty.json', '{}'))).toEqual({});
  });

  it('says the file is missing, in one line, with exit code 2', () => {
    const path = join(dir, 'nope.json');
    const error = errorOf(path);
    expect(error.exitCode).toBe(EXIT_USAGE);
    expect(EXIT_USAGE).toBe(2);
    expect(error.message).toContain('mapping file not found');
    expect(error.message).toContain(path);
    expect(error.message).toContain('--map');
    expect(error.message).not.toContain('\n');
  });

  it('says the file cannot be read (a directory here), with exit code 2', () => {
    const error = errorOf(dir);
    expect(error.exitCode).toBe(2);
    expect(error.message).toContain('cannot read mapping file');
    expect(error.message).toContain('EISDIR');
    expect(error.message).not.toContain('\n');
  });

  it('says the file is not valid JSON, with exit code 2', () => {
    const error = errorOf(file('broken.json', '{"[EMAIL_1]": "anna@example.com"'));
    expect(error.exitCode).toBe(2);
    expect(error.message).toContain('is not valid JSON');
    expect(error.message).not.toContain('\n');
  });

  it('says an empty file is not valid JSON', () => {
    expect(errorOf(file('zero.json', '')).message).toContain('is not valid JSON');
  });

  it.each([
    ['an array', '["[EMAIL_1]"]'],
    ['null', 'null'],
    ['a string', '"[EMAIL_1]"'],
    ['non-string values', '{"[EMAIL_1]": 42}'],
  ])('rejects valid JSON that is %s', (_, content) => {
    const error = errorOf(file('shape.json', content));
    expect(error.exitCode).toBe(2);
    expect(error.message).toContain('is not a blackbar mapping');
  });
});
