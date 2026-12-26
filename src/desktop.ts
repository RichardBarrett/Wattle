import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';

export interface Launcher {
  executable: string;
  icon: string;
  configDir: string;
  dataDir: string;
}

const id = 'io.github.richardbarrett.Wattle';
const startupPath = (l: Launcher) => join(l.configDir, 'autostart', id + '.desktop');
const shortcutPath = (l: Launcher) => join(l.dataDir, 'applications', id + '.desktop');
const iconPath = (l: Launcher) => join(l.dataDir, 'icons/hicolor/512x512/apps', id + '.png');

function command(executable: string, hidden: boolean): string {
  if (!isAbsolute(executable) || /[=\x00-\x1f\x7f]/.test(executable)) {
    throw new Error('Choose an absolute path for Wattle without control characters or an equals sign.');
  }
  // Desktop entries have two layers of escaping, first Exec quoting and then
  // string escaping. Percent escapes are expanded by the desktop launcher.
  const quoted = executable
    .replace(/["$`\\]/g, '\\$&')
    .replaceAll('\\', '\\\\')
    .replaceAll('%', '%%');
  // GIO checks the executable's existence before expanding %% in Exec.
  const prefix = executable.includes('%') ? '/usr/bin/env ' : '';
  return `Exec=${prefix}"${quoted}"${hidden ? ' --startup' : ''}`;
}

function entry(l: Launcher, hidden: boolean): string {
  return [
    '[Desktop Entry]',
    'Type=Application',
    'Name=Wattle',
    'Comment=Chat using WhatsApp Web',
    command(l.executable, hidden),
    'Icon=' + id,
    'Terminal=false',
    'Categories=Network;InstantMessaging;',
    'StartupWMClass=io.github.richardbarrett.Wattle',
    '',
  ].join('\n');
}

// Replace entries atomically, including when the existing path is a symlink.
function save(path: string, data: string | Buffer): void {
  mkdirSync(dirname(path), { recursive: true });
  const temp = path + '.' + randomUUID();
  try {
    writeFileSync(temp, data, { flag: 'wx', mode: 0o644 });
    renameSync(temp, path);
  } finally {
    rmSync(temp, { force: true });
  }
}

function matches(l: Launcher, hidden: boolean): boolean {
  try {
    const lines = readFileSync(hidden ? startupPath(l) : shortcutPath(l), 'utf8').split(/\r?\n/);
    return (
      (lines.includes(command(l.executable, hidden)) || (hidden && lines.includes(command(l.executable, true).replace(/ --startup$/, ' --hidden')))) &&
      !lines.includes('Hidden=true') &&
      !(hidden ? lines.includes('X-GNOME-Autostart-enabled=false') : lines.includes('NoDisplay=true'))
    );
  } catch {
    return false;
  }
}

export function isAutostartEnabled(l: Launcher): boolean {
  return matches(l, true);
}

export function setAutostart(l: Launcher, enabled: boolean): void {
  if (enabled) save(startupPath(l), entry(l, true));
  else rmSync(startupPath(l), { force: true });
}

export function installShortcut(l: Launcher): void {
  const text = entry(l, false);
  // AppImage mount points are ephemeral, so persist a copy under XDG_DATA_HOME.
  save(iconPath(l), readFileSync(l.icon));
  const assets = dirname(l.icon);
  for (const size of [16, 22, 24, 32, 48, 64, 128, 256]) {
    const source = join(assets, 'icons', size + '.png');
    if (existsSync(source)) save(join(l.dataDir, `icons/hicolor/${size}x${size}/apps`, id + '.png'), readFileSync(source));
  }
  const master = join(assets, 'icon.svg');
  if (existsSync(master)) save(join(l.dataDir, 'icons/hicolor/scalable/apps', id + '.svg'), readFileSync(master));
  save(shortcutPath(l), text);
}

export function hasShortcut(l: Launcher): boolean {
  return matches(l, false) && existsSync(iconPath(l));
}

export function parseUnread(title: string): number {
  const match = /^\s*\(\s*(\d+(?:[,.\s]\d{3})*)\+?\s*\)/.exec(title.replace(/[\u200e\u200f]/g, ''));
  return match ? Math.min(Number(match[1].replace(/\D/g, '')), Number.MAX_SAFE_INTEGER) : 0;
}

type Rect = { x: number; y: number; width: number; height: number };

/** Keep the restored window fully on the work area with the largest overlap. */
export function clampWindow(bounds: Rect, displays: Rect[]): Rect {
  const integer = (n: number, fallback: number) => (Number.isFinite(n) ? Math.round(n) : fallback);
  const w = Math.max(820, integer(bounds.width, 1120));
  const h = Math.max(580, integer(bounds.height, 760));
  const valid = displays.filter(
    (d) => [d.x, d.y, d.width, d.height].every(Number.isFinite) && d.width > 0 && d.height > 0,
  );
  let target = valid[0] ?? { x: 0, y: 0, width: 1280, height: 800 };
  const x = integer(bounds.x, target.x);
  const y = integer(bounds.y, target.y);
  let best = 0;
  for (const d of valid) {
    const overlapX = Math.min(x + w, d.x + d.width) - Math.max(x, d.x);
    const overlapY = Math.min(y + h, d.y + d.height) - Math.max(y, d.y);
    const area = Math.max(0, overlapX) * Math.max(0, overlapY);
    if (area > best) {
      target = d;
      best = area;
    }
  }
  const width = Math.min(w, target.width);
  const height = Math.min(h, target.height);
  return {
    x: Math.max(target.x, Math.min(x, target.x + target.width - width)),
    y: Math.max(target.y, Math.min(y, target.y + target.height - height)),
    width,
    height,
  };
}
