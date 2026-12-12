// Build-only dependencies, fetched over HTTPS and verified before unpacking.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { basename, resolve } from 'node:path';

export const project = resolve(import.meta.dirname, '..');

export async function matches(path, expected) {
  if (!existsSync(path)) return false;
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex') === expected;
}

export async function download(url, checksum) {
  const cache = resolve(project, '.cache', 'downloads');
  mkdirSync(cache, { recursive: true });
  const file = resolve(cache, checksum.slice(0, 12) + '-' + basename(url));
  if (await matches(file, checksum)) return file;
  const partial = file + '.' + process.pid + '.part';
  try {
    console.log('Downloading ' + basename(url));
    execFileSync(
      'curl',
      [
        '--disable',
        '--proto',
        '=https',
        '--fail',
        '--silent',
        '--show-error',
        '--location',
        '--retry',
        '3',
        '--connect-timeout',
        '20',
        '-o',
        partial,
        url,
      ],
      { stdio: 'inherit' },
    );
    if (!(await matches(partial, checksum))) throw new Error('SHA-256 mismatch for ' + url);
    renameSync(partial, file);
    return file;
  } finally {
    rmSync(partial, { force: true });
  }
}
