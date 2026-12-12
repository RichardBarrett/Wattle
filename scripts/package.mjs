// Build from compiled source on Linux x86-64. No sudo, system-wide changes or
// packaging services required. Optional arguments select appimage, deb or rpm.
import { execFileSync } from 'node:child_process';
import electronPath from 'electron';
import {
  chmodSync,
  closeSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { ensureCodecs } from './codecs.mjs';
import { download, project } from './download.mjs';

if (process.platform !== 'linux' || process.arch !== 'x64') {
  throw new Error('Build these packages on x86-64 Linux.');
}
const formats = ['appimage', 'deb', 'rpm'];
const targets = process.argv.length > 2 ? process.argv.slice(2) : formats;
if (!targets.every((t) => formats.includes(t))) throw new Error('Expected appimage, deb or rpm.');
const meta = JSON.parse(readFileSync(join(project, 'package.json'), 'utf8'));
const { name, productName, version, main, type, description } = meta;
const id = 'io.github.richardbarrett.Wattle';
const codecs = await ensureCodecs();
const sourceBuiltCodecs = Boolean(process.env.WATTLE_BUILT_CODECS_DIR);
const release = join(project, 'release');
mkdirSync(release, { recursive: true });
const stage = mkdtempSync(join(release, '.pack-'));
const appDir = join(stage, 'AppDir');
const payload = join(appDir, 'opt', name);
const code = join(payload, 'resources', 'app');
const desktop = id + '.desktop';
const icon = id + '.png';
const run = (command, args) => execFileSync(command, args, { cwd: stage, stdio: 'inherit' });

function assemble() {
  cpSync(dirname(electronPath), payload, { recursive: true });
  renameSync(join(payload, 'electron'), join(payload, name));
  // Native packages install this helper as root, enabling Chromium's sandbox
  // where the host restricts unprivileged user namespaces. AppImage mounts
  // ignore setuid and therefore require user namespace support.
  chmodSync(join(payload, 'chrome-sandbox'), 0o4755);
  rmSync(join(payload, 'resources', 'default_app.asar'), { force: true });
  mkdirSync(code, { recursive: true });
  for (const folder of ['assets', 'dist', 'ui', 'data']) {
    cpSync(join(project, folder), join(code, folder), { recursive: true });
  }
  for (const doc of ['LICENSE', 'README.md', 'THIRD_PARTY.md', 'PRIVACY.md', 'CHANGELOG.md']) {
    if (existsSync(join(project, doc))) copyFileSync(join(project, doc), join(code, doc));
  }
  for (const file of [main, 'assets/icon.png', 'assets/FFmpeg-LICENSE.txt']) {
    if (!statSync(join(code, file)).isFile()) throw new Error('Missing ' + file);
  }
  writeFileSync(
    join(code, 'package.json'),
    JSON.stringify({ name, productName, version, main, type, description, desktopName: id + '.desktop', license: meta.license }),
  );
  const bin = join(payload, 'resources', 'bin');
  mkdirSync(bin);
  for (const file of ['ffmpeg', 'ffprobe']) {
    copyFileSync(join(codecs, file), join(bin, file));
    chmodSync(join(bin, file), 0o755);
  }
  if (sourceBuiltCodecs) {
    cpSync(join(codecs,'..','licenses'),join(code,'assets','codec-licenses'),{recursive:true});
    copyFileSync(join(codecs,'..','BUILD-CONFIG.txt'),join(code,'assets','CODEC-BUILD-CONFIG.txt'));
  }
  copyFileSync(join(code, 'assets', 'icon.png'), join(appDir, icon));
  writeFileSync(
    join(appDir, desktop),
    [
      '[Desktop Entry]',
      'Type=Application',
      'Name=' + productName,
      'Comment=' + description,
      'Exec=' + name,
      'Icon=' + id,
      'StartupWMClass=' + id,
      'Terminal=false',
      'Categories=Network;InstantMessaging;',
      'Keywords=WhatsApp;Chat;Messaging;',
      'X-AppImage-Version=' + version,
      '',
    ].join('\n'),
  );
}

async function appImage() {
  // Prefix the squashfs image with the upstream statically linked Type 2 runtime.
  const runtime = await download(
    'https://github.com/AppImage/type2-runtime/releases/download/20251108/runtime-x86_64',
    '2fca8b443c92510f1483a883f60061ad09b46b978b2631c807cd873a47ec260d',
  );
  symlinkSync(icon, join(appDir, '.DirIcon'));
  writeFileSync(
    join(appDir, 'AppRun'),
    [
      '#!/bin/sh',
      'set -eu',
      'if [ -z "${APPDIR:-}" ]; then APPDIR=$(dirname "$0"); fi',
      'exec "$APPDIR/opt/' + name + '/' + name + '" "$@"',
      '',
    ].join('\n'),
    { mode: 0o755 },
  );
  const file = productName + '-' + version + '-x86_64.AppImage';
  const out = join(stage, file);
  run('mksquashfs', [
    'AppDir',
    file,
    '-noappend',
    '-all-root',
    '-quiet',
    '-no-progress',
    '-comp',
    'zstd',
    '-Xcompression-level',
    '12',
    '-b',
    '1M',
    '-offset',
    String(statSync(runtime).size),
  ]);
  const fd = openSync(out, 'r+');
  try {
    writeFileSync(fd, readFileSync(runtime));
  } finally {
    closeSync(fd);
  }
  chmodSync(out, 0o755);
  renameSync(out, join(release, file));
  console.log('Created ' + file);
}

async function nativePackages(formats) {
  const archive = await download(
    'https://github.com/goreleaser/nfpm/releases/download/v2.49.2/nfpm_2.49.2_Linux_x86_64.tar.gz',
    '494554fc9105c0bcea5c5e8e6cb9b4ac155ff5b22f27501c9e9e8d8803ca1c15',
  );
  run('tar', ['-xzf', archive, 'nfpm']);
  const config = {
    name,
    version,
    release: '1',
    arch: 'amd64',
    platform: 'linux',
    section: 'net',
    description,
    maintainer: 'Wattle local build <wattle@localhost>',
    license: [meta.license || 'LicenseRef-Private', 'MIT', 'GPL-3.0-or-later'].join(' AND '),
    contents: [
      { src: 'AppDir/opt/' + name, dst: '/opt/' + name, type: 'tree' },
      { src: '/opt/' + name + '/' + name, dst: '/usr/bin/' + name, type: 'symlink' },
      { src: 'AppDir/' + desktop, dst: '/usr/share/applications/' + desktop },
      { src: join(code, 'data', id + '.metainfo.xml'), dst: '/usr/share/metainfo/' + id + '.metainfo.xml' },
      ... [16, 22, 24, 32, 48, 64, 128, 256, 512].map((size) => ({
        src: join(code, 'assets', 'icons', size + '.png'),
        dst: '/usr/share/icons/hicolor/' + size + 'x' + size + '/apps/' + icon,
      })),
      { src: join(code, 'assets/icon.svg'), dst: '/usr/share/icons/hicolor/scalable/apps/' + id + '.svg' },
    ],
    overrides: {
      deb: {
        depends: [
          'libgtk-3-0t64 | libgtk-3-0',
          'libnss3',
          'libasound2t64 | libasound2',
          'libgbm1',
          'libcups2t64 | libcups2',
          'libudev1',
          'libxkbcommon0',
          'libstdc++6', 'libgcc-s1', 'zlib1g', 'libegl1',
          'libgles2',
          'xdg-utils',
        ],
      },
      rpm: {
        depends: [
          'libstdc++', 'libgcc', 'zlib', 'gtk3',
          'nss',
          'alsa-lib',
          'mesa-libgbm',
          'cups-libs',
          'libxkbcommon',
          'libglvnd-egl',
          'libglvnd-gles',
          'xdg-utils',
        ],
      },
    },
    deb: { compression: 'gzip' },
    rpm: { compression: 'zstd' },
  };
  writeFileSync(join(stage, 'nfpm.yaml'), JSON.stringify(config, null, 2));
  for (const format of formats) {
    const file =
      format === 'deb' ? name + '_' + version + '-1_amd64.deb' : name + '-' + version + '-1.x86_64.rpm';
    run('./nfpm', ['package', '--packager', format, '--target', file]);
    renameSync(join(stage, file), join(release, file));
    console.log('Created ' + file);
  }
}

try {
  assemble();
  if (targets.includes('appimage')) await appImage();
  const native = targets.filter((t) => t !== 'appimage');
  if (native.length) await nativePackages(native);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
