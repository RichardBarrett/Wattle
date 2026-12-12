import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { basename, isAbsolute, join } from 'node:path';
import { convertMedia } from './media';

type Mode = 'auto' | 'force';
interface Item {
  id: string;
  input: string;
  result?: string;
  converted: boolean;
  mode: Mode;
  status: 'queued' | 'working' | 'ready' | 'error';
  progress: number;
  reason: string;
  bytes?: number;
  abort: AbortController;
}

/** Local paths never cross into the remote page. Only the user can initiate a
 * file drag. Run one encoder at a time to leave the desktop responsive. */
export class MediaQueue {
  private items = new Map<string, Item>();
  private running = false;
  private closing = false;

  constructor(
    private root: string,
    private codecs: string,
    private notify: () => void,
  ) {
    this.clean();
  }
  private clean() {
    // Own disposable conversion directory under this profile. Never delete inputs.
    rmSync(this.root, { force: true, recursive: true, maxRetries: 2 });
  }
  summary() {
    return [...this.items.values()].map(
      ({ id, input, result, status, reason, progress, converted, bytes }) => ({
        id,
        name: basename(result || input),
        source: basename(input),
        status,
        reason,
        progress,
        converted,
        bytes,
      }),
    );
  }
  enqueue(paths: string[], mode: Mode) {
    if (this.closing || paths.length === 0) return;
    if (this.items.size + paths.length > 100)
      throw Error('Prepare up to 100 files at once. Clear some files to add more.');
    if (paths.some((p) => typeof p !== 'string' || !isAbsolute(p) || p.includes('\0')))
      throw Error('Select local files.');
    for (const input of paths) {
      const id = randomUUID();
      this.items.set(id, {
        id,
        input,
        mode,
        abort: new AbortController(),
        status: 'queued',
        progress: 0,
        converted: false,
        reason: 'Waiting',
      });
    }
    this.notify();
    void this.pump();
  }
  file(id: string) {
    const item = this.items.get(id);
    return item?.status === 'ready' ? item.result : undefined;
  }
  remove(id?: string) {
    for (const item of this.items.values()) {
      if (id && id !== item.id) continue;
      item.abort.abort();
      this.items.delete(item.id);
      // A drop into WhatsApp can still be uploading. Keep its backing file until quit.
    }
    this.notify();
  }
  close() {
    this.closing = true;
    this.remove();
    try {
      this.clean();
    } catch {
      /* retry on next launch */
    }
  }
  private async pump() {
    if (this.running) return;
    this.running = true;
    try {
      for (const item of this.items.values()) {
        if (this.closing || item.status !== 'queued') continue;
        item.status = 'working';
        item.reason = 'Checking file';
        this.notify();
        const signal = item.abort.signal;
        try {
          const result = await convertMedia(item.input, this.root, {
            ffmpeg: join(this.codecs, 'ffmpeg'),
            ffprobe: join(this.codecs, 'ffprobe'),
            signal,
            mode: item.mode,
            onProgress: (f) => {
              if (signal.aborted) return;
              item.progress = Math.round(100 * f);
              item.reason = 'Preparing';
              this.notify();
            },
          });
          if (signal.aborted) continue;
          item.bytes = (await stat(result.path)).size;
          item.status = 'ready';
          item.result = result.path;
          item.reason = result.reason;
          item.converted = result.converted;
        } catch (e) {
          if (signal.aborted) continue;
          item.status = 'error';
          item.reason =
            e instanceof Error && !('code' in e)
              ? e.message
              : 'Could not access this file. Check its location and permissions.';
        }
        this.notify();
      }
    } finally {
      this.running = false;
    }
  }
}
