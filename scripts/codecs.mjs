// Supply the same standalone x86-64 Linux tools for development and release.
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { download, matches, project } from './download.mjs';

const build = 'ffmpeg-N-129876-gaf226e2171-linux64-gpl';
const url =
  'https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/' +
  'autobuild-2026-12-11-12-45/' +
  build +
  '.tar.xz';
const checksum = '4a9ae1fd02877b67f208a50f4fb250659908282496c4de87f22785d2c79701be';
const binaries = {
  ffmpeg: 'ef671f8481fce6501557a1d9b9924f963dabae47d25c2ce4f60916e500dff90b',
  ffprobe: '1d64043c17796a94947fce69ad8fa908d2d346a554da047c93cfdb2419be8483',
};

async function verified(dir) {
  for (const [tool, sha] of Object.entries(binaries)) {
    if (!(await matches(resolve(dir, tool), sha))) return false;
  }
  return true;
}

export async function ensureCodecs() {
  if (process.env.WATTLE_BUILT_CODECS_DIR) {
    const dir = resolve(process.env.WATTLE_BUILT_CODECS_DIR);
    const root = resolve(dir, '..');
    for (const file of ['ffmpeg', 'ffprobe']) {
      if (!existsSync(resolve(dir,file))) throw Error('Build the codec tools before packaging.');
    }
    if (!existsSync(resolve(root,'BUILD-CONFIG.txt')) || !existsSync(resolve(root,'licenses'))) {
      throw Error('The source-built codec directory lacks its build configuration or licences.');
    }
    return dir;
  }
  const dir = resolve(process.env.WATTLE_CODECS_DIR || resolve(project, '.cache', 'codecs'));
  if (await verified(dir)) return dir;
  // The override names an existing directory owned by the caller. Never replace its contents.
  if (process.env.WATTLE_CODECS_DIR) {
    throw new Error(
      'WATTLE_CODECS_DIR must contain the pinned ffmpeg and ffprobe binaries. Unset it to download them.',
    );
  }
  const archive = await download(url, checksum);
  mkdirSync(dir, { recursive: true });
  const temp = mkdtempSync(resolve(dir, '.unpack-'));
  try {
    execFileSync(
      'tar',
      [
        '-xJf',
        archive,
        '-C',
        temp,
        '--strip-components=2',
        ...Object.keys(binaries).map((tool) => build + '/bin/' + tool),
      ],
      { stdio: 'inherit' },
    );
    if (!(await verified(temp))) throw new Error('Unexpected FFmpeg executable checksum.');
    for (const tool of Object.keys(binaries)) {
      chmodSync(resolve(temp, tool), 0o755);
      renameSync(resolve(temp, tool), resolve(dir, tool));
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
  return dir;
}

if (resolve(process.argv[1]) === import.meta.filename) {
  console.log('Verified FFmpeg and FFprobe in ' + (await ensureCodecs()));
}
