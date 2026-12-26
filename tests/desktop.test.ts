import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import {
  clampWindow,
  hasShortcut,
  installShortcut,
  isAutostartEnabled,
  type Launcher,
  parseUnread,
  setAutostart,
} from '../src/desktop';

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'wattle-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const l: Launcher = {
    executable: join(root, 'Wattle Linux.AppImage'),
    icon: join(root, 'source.png'),
    configDir: join(root, 'config'),
    dataDir: join(root, 'data'),
  };
  writeFileSync(l.icon, 'example');
  return {
    l,
    autostart: join(l.configDir, 'autostart/io.github.richardbarrett.Wattle.desktop'),
    shortcut: join(l.dataDir, 'applications/io.github.richardbarrett.Wattle.desktop'),
    icon: join(l.dataDir, 'icons/hicolor/512x512/apps/io.github.richardbarrett.Wattle.png'),
  };
}

test('launch at login is opt-in and independent of the menu entry', (t) => {
  const { l, autostart, shortcut, icon } = fixture(t);
  assert.equal(isAutostartEnabled(l), false);
  assert.equal(hasShortcut(l), false);
  setAutostart(l, true);
  assert.equal(isAutostartEnabled(l), true);
  assert.ok(readFileSync(autostart, 'utf8').includes(`Exec="${l.executable}" --startup\n`));
  writeFileSync(autostart, readFileSync(autostart, 'utf8').replace(' --startup', ' --hidden'));
  assert.equal(isAutostartEnabled(l), true, 'Existing startup entries are recognised');
  setAutostart(l, true);
  assert.equal(hasShortcut(l), false);
  installShortcut(l);
  assert.ok(readFileSync(shortcut, 'utf8').includes(`Exec="${l.executable}"\n`));
  assert.match(readFileSync(shortcut, 'utf8'), /^StartupWMClass=io.github.richardbarrett.Wattle$/m);
  rmSync(l.icon);
  assert.equal(readFileSync(icon, 'utf8'), 'example');
  assert.equal(hasShortcut(l), true);
  const moved = { ...l, executable: l.executable + '.moved' };
  assert.equal(hasShortcut(moved), false);
  assert.equal(isAutostartEnabled(moved), false);
  writeFileSync(autostart, 'Hidden=true\n', { flag: 'a' });
  assert.equal(isAutostartEnabled(l), false);
  setAutostart(l, false);
  setAutostart(l, false);
  assert.equal(existsSync(autostart), false);
  assert.equal(hasShortcut(l), true);
});

test('Exec escapes both the argument and desktop value, and never inserts new fields', (t) => {
  const { l, shortcut } = fixture(t);
  l.executable = '/tmp/Wattle "$HOME" `literal` \\ %F.AppImage';
  installShortcut(l);
  const exec = readFileSync(shortcut, 'utf8')
    .split('\n')
    .find((line) => line.startsWith('Exec='));
  assert.equal(
    exec,
    'Exec=/usr/bin/env "/tmp/Wattle \\\\"\\\\$HOME\\\\" \\\\`literal\\\\` \\\\\\\\ %%F.AppImage"',
  );
  for (const executable of ['relative file', '/tmp/bad\nHidden=true', '/tmp/bad=file']) {
    assert.throws(() => setAutostart({ ...l, executable }, true));
  }
});

test('unread title handles large counts, overflow marks and bidi characters', () => {
  assert.equal(parseUnread('WhatsApp'), 0);
  assert.equal(parseUnread('(4) WhatsApp'), 4);
  assert.equal(parseUnread('(99+) WhatsApp'), 99);
  assert.equal(parseUnread('\u200f(2,310) WhatsApp'), 2310);
  assert.equal(parseUnread('Talk (9)'), 0);
  assert.equal(parseUnread('(abc) WhatsApp'), 0);
});

test('restore uses the monitor with the greatest overlap, even at negative coordinates', () => {
  const right = { x: 0, y: 20, width: 1440, height: 880 };
  const left = { x: -1280, y: 0, width: 1280, height: 900 };
  const saved = { x: -800, y: 40, width: 1000, height: 680 };
  assert.deepEqual(clampWindow(saved, [right, left]), { ...saved, x: -1000 });
  assert.deepEqual(clampWindow(saved, [right]), { ...saved, x: 0 });
  assert.deepEqual(clampWindow(saved, [{ x: 0, y: 0, width: 640, height: 480 }]), {
    x: 0,
    y: 0,
    width: 640,
    height: 480,
  });
  assert.deepEqual(clampWindow({ x: 3000, y: 4000, width: 2, height: 3 }, [right]), {
    x: 620,
    y: 320,
    width: 820,
    height: 580,
  });
  assert.deepEqual(clampWindow({ x: Infinity, y: NaN, width: NaN, height: -1 }, [right]), {
    x: 0,
    y: 20,
    width: 1120,
    height: 580,
  });
});
