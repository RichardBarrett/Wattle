import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { MediaQueue } from '../src/queue';

test('queue rejects invalid selections and only releases ready files by id', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'wattle-queue-'));
  t.after(() => rm(dir, { force: true, recursive: true }));
  const original = join(dir, 'example.pdf');
  const out = join(dir, 'prepared');
  writeFileSync(original, 'untouched');
  let finish!: () => void;
  const ready = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const queue = new MediaQueue(out, dir, () => {
    if (queue.summary().some((f) => f.status === 'ready')) finish();
  });
  assert.throws(() => queue.enqueue(['../x'], 'auto'));
  assert.throws(() => queue.enqueue(Array(101).fill(original), 'auto'));
  queue.enqueue([join(dir, 'missing.jpg'), original], 'auto');
  const initial = queue.summary();
  assert.equal(queue.file(initial[1].id), undefined);
  await ready;
  const items = queue.summary();
  assert.deepEqual(
    items.map((f) => f.status),
    ['error', 'ready'],
  );
  assert.ok(!JSON.stringify(items).includes(dir));
  assert.equal(queue.file(items[1].id), original);
  queue.remove(items[1].id);
  assert.equal(queue.file(items[1].id), undefined);
  queue.close();
  assert.equal(existsSync(out), false);
  assert.equal(readFileSync(original, 'utf8'), 'untouched');
});
