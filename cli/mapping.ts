import { readFileSync } from 'node:fs';
import type { Mapping } from '../src/index.js';

/** Exit code for a broken invocation or input the user has to fix. */
export const EXIT_USAGE = 2;

/** An error the CLI prints as one line, without a stack trace. */
export class CliError extends Error {
  readonly exitCode: number;
  constructor(message: string, exitCode = EXIT_USAGE) {
    super(message);
    this.name = 'CliError';
    this.exitCode = exitCode;
  }
}

function readMappingText(path: string): string {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT')
      throw new CliError(
        `blackbar: mapping file not found: ${path}. Check the --map path, it should be the file "blackbar redact --map" wrote.`,
      );
    throw new CliError(
      `blackbar: cannot read mapping file ${path} (${code ?? 'unknown error'}). Check that it is a file and you may read it.`,
    );
  }
}

/** A mapping is a flat object of token → original value, as `redact` writes it. */
function isMapping(value: unknown): value is Mapping {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((v) => typeof v === 'string')
  );
}

/** Reads and checks a mapping file. Throws a `CliError` with a friendly message on any problem. */
export function loadMapping(path: string): Mapping {
  const text = readMappingText(path);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new CliError(
      `blackbar: mapping file ${path} is not valid JSON. Use the file "blackbar redact --map" wrote, unchanged.`,
    );
  }
  if (!isMapping(parsed))
    throw new CliError(
      `blackbar: mapping file ${path} is not a blackbar mapping (expected an object of token to text). Use the file "blackbar redact --map" wrote.`,
    );
  return parsed;
}
