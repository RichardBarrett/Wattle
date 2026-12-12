import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { convertMedia } from '../src/media';

const directory = process.env.WATTLE_CODECS_DIR || resolve(__dirname, '../.cache/codecs');
const tool = (name: string) => (existsSync(join(directory, name)) ? join(directory, name) : name);
const fixtureTools = { ffmpeg: tool('ffmpeg'), ffprobe: tool('ffprobe') };
// Fixtures may need encoders that are intentionally absent from the converter.
const targetDir = process.env.WATTLE_TEST_CODECS_DIR;
const tools = targetDir ? {ffmpeg:join(targetDir,'ffmpeg'),ffprobe:join(targetDir,'ffprobe')} : fixtureTools;
const root = mkdtempSync(join(tmpdir(), 'wattle-test-'));
const target = join(root, 'converted');
after(() => rmSync(root, { recursive: true, force: true }));
const encode = (name: string, args: string[]) => {
  const path = join(root, name);
  execFileSync(fixtureTools.ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error', ...args, path]);
  return path;
};
const streams = (path: string) =>
  JSON.parse(
    execFileSync(
      tools.ffprobe,
      [
        '-v',
        'error',
        '-show_entries',
        'stream=codec_name,pix_fmt,width,height,color_transfer,nb_frames',
        '-of',
        'json',
        path,
      ],
      { encoding: 'utf8' },
    ),
  ).streams as {
    codec_name: string;
    pix_fmt?: string;
    width?: number;
    height?: number;
    color_transfer?: string;
    nb_frames?: string;
  }[];
const encoders = execFileSync(fixtureTools.ffmpeg, ['-hide_banner', '-encoders'], { encoding: 'utf8' });
const decoders = execFileSync(tools.ffmpeg, ['-hide_banner', '-decoders'], { encoding: 'utf8' });
const bundledOnly = 'Run npm run codecs to test against the release codecs';
const videoSource = ['-f', 'lavfi', '-i', 'testsrc2=size=160x120:rate=10:duration=0.4'];
const audioSource = ['-f', 'lavfi', '-i', 'sine=frequency=512:duration=0.4'];
const x264 = encoders.includes('libx264') ? ['-c:v', 'libx264'] : ['-c:v', 'libopenh264', '-b:v', '1M'];

test('passes documents through without invoking FFmpeg, rejects symlinks and directories', async () => {
  const path = join(root, 'report.pdf');
  writeFileSync(path, 'document');
  const result = await convertMedia(path, target, { ffmpeg: '', ffprobe: '', mode: 'force' });
  assert.equal(result.path, path);
  assert.equal(result.converted, false);
  assert.equal(result.kind, 'document');
  symlinkSync(path, join(root, 'link'));
  await assert.rejects(convertMedia(join(root, 'link'), target, tools), /regular/);
  await assert.rejects(convertMedia(root, target, tools), /regular/);
});

test('converts VP9/Opus to fast-start MP4 and keeps both streams and the original intact', async () => {
  const input = encode('-A file "50%".WEBM', [
    ...videoSource,
    ...audioSource,
    '-c:v',
    'libvpx-vp9',
    '-c:a',
    'libopus',
  ]);
  const original = readFileSync(input);
  const progress: number[] = [];
  const result = await convertMedia(input, target, { ...tools, onProgress: (f) => progress.push(f) });
  assert.equal(result.kind, 'video');
  assert(result.converted);
  assert.equal(extname(result.path), '.mp4');
  assert.deepEqual(
    streams(result.path).map((s) => s.codec_name),
    ['h264', 'aac'],
  );
  assert.equal(streams(result.path)[0].pix_fmt, 'yuv420p');
  const mp4 = readFileSync(result.path);
  assert(mp4.indexOf('moov') > 0 && mp4.indexOf('moov') < mp4.indexOf('mdat'));
  assert.deepEqual(readFileSync(input), original);
  assert.equal(progress[0], 0);
  assert.equal(progress.at(-1), 1);
  assert.deepEqual(
    progress,
    [...progress].sort((a, b) => a - b),
  );
  assert(progress.some((n) => n > 0 && n < 1));
  assert.equal((await convertMedia(result.path, target, tools)).path, result.path);
});

test('remuxes compatible MOV and MKV without quality loss, force recompresses a compatible MP4', async () => {
  for (const extension of ['mov', 'mkv']) {
    const input = encode('lossless.' + extension, [...videoSource, ...audioSource, ...x264, '-c:a', 'aac']);
    const copy = await convertMedia(input, target, tools);
    assert.match(copy.reason, /without re-encoding/);
    const forced = await convertMedia(copy.path, target, { ...tools, mode: 'force' });
    assert.notEqual(forced.path, copy.path);
    assert.match(forced.reason, /H.264/);
    assert.deepEqual(
      streams(forced.path).map((s) => s.codec_name),
      ['h264', 'aac'],
    );
  }
});

test(
  'converts 10-bit HDR HEVC and AV1 and handles silent video',
  {
    skip: encoders.includes('libx265') && encoders.includes('libaom-av1') ? false : bundledOnly,
  },
  async () => {
    for (const [name, ...flags] of [
      [
        'hevc.mp4',
        '-vf',
        'format=yuv420p10le',
        '-colorspace',
        'bt2020nc',
        '-color_trc',
        'smpte2084',
        '-color_primaries',
        'bt2020',
        '-c:v',
        'libx265',
        '-x265-params',
        'log-level=error:pools=none',
      ],
      ['av1.mkv', '-c:v', 'libaom-av1', '-cpu-used', '8'],
    ]) {
      const input = encode(name, [...videoSource, ...flags]);
      const result = await convertMedia(input, target, tools);
      assert(result.converted);
      assert.deepEqual(
        streams(result.path).map((s) => s.codec_name),
        ['h264'],
      );
      if (name === 'hevc.mp4') assert.equal(streams(result.path)[0].color_transfer, 'bt709');
    }
  },
);

test('converts FLAC, WAV and Ogg, preserving compatible MP3, M4A and AAC', async () => {
  for (const ext of ['flac', 'wav', 'ogg', 'mp3', 'm4a', 'aac']) {
    const input = encode('sound.' + ext, [...audioSource, ...(ext === 'ogg' ? ['-c:a', 'libopus'] : [])]);
    const result = await convertMedia(input, target, tools);
    assert.equal(result.kind, 'audio');
    if (['mp3', 'm4a', 'aac'].includes(ext)) assert.equal(result.path, input);
    else {
      assert(result.converted);
      assert.deepEqual(
        streams(result.path).map((s) => s.codec_name),
        ['mp3'],
      );
    }
  }
});

test('handles still and animated images, literal pattern characters and repeated filenames', async () => {
  const image = encode('100%03d.bmp', [...videoSource, '-frames:v', '1', '-update', '1']);
  const copies = await Promise.all([convertMedia(image, target, tools), convertMedia(image, target, tools)]);
  assert.notEqual(copies[0].path, copies[1].path);
  assert.equal(copies[0].kind, 'image');
  assert.equal(streams(copies[0].path)[0].codec_name, 'mjpeg');
  for (const ext of ['jpg', 'png', 'webp', 'gif']) {
    const photo = encode('still.' + ext, [...videoSource, '-frames:v', '1']);
    const result = await convertMedia(photo, target, tools);
    assert.equal(result.path, photo);
    assert.equal(result.kind, 'image');
  }
  const gif = encode('animation.gif', videoSource);
  const animated = await convertMedia(gif, target, { ...tools, mode: 'force' });
  assert.equal(animated.kind, 'video');
  assert(Number(streams(animated.path)[0].nb_frames) > 1);
  const tiff = encode('alpha.tiff', [
    '-f',
    'lavfi',
    '-i',
    'color=c=red@0.5:s=128x64,format=rgba',
    '-frames:v',
    '1',
  ]);
  const transparent = await convertMedia(tiff, target, tools);
  assert.equal(streams(transparent.path)[0].pix_fmt, 'rgba');
});

test(
  'reassembles the full cropped HEIC grid, rather than just decoding the first tile',
  {
    skip: /\bhevc\s+HEVC/.test(decoders) ? false : bundledOnly,
  },
  async () => {
    // Local fixture with two 64×48 solid-blue HEVC tiles generated by libx265.
    // The primary HEIF grid item clips the right and bottom edges to 126×46.
    const fixture =
      'AAAAGGZ0eXBoZWljAAAAAG1pZjFoZWljAAABvG1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAHBpY3QAAAAAAAAAAAAAAAAAAAAADnBpdG0AAAAAAAMAAAA6aWxvYwAAAABEAAADAAEAAAABAAAB3AAAABkAAgAAAAEAAAH1AAAAGQADAAAAAQAAAg4AAAAIAAAATWlpbmYAAAAAAAMAAAAVaW5mZQIAAAEAAQAAaHZjMQAAAAAVaW5mZQIAAAEAAgAAaHZjMQAAAAAVaW5mZQIAAAAAAwAAZ3JpZAAAAAAcaXJlZgAAAAAAAAAQZGltZwADAAIAAQACAAAA3mlwcnAAAAC1aXBjbwAAAHVodmNDAQFgAAAAkAAAAAAAHvAA/P34+AAADwOgAAEAGEABDAH//wFgAAADAJAAAAMAAAMAHpWYCaEAAQApQgEBAWAAAAMAkAAAAwAAAwAeoCCDFllZrkyvAWgIAAADAAgAAAMAyECiAAEABkQBwXPQiQAAABRpc3BlAAAAAAAAAEAAAAAwAAAAEHBpeGkAAAAAAwgICAAAABRpc3BlAAAAAAAAAH4AAAAuAAAAIWlwbWEAAAAAAAAAAwABA4ECAwACA4ECAwADAgQDAAAAQm1kYXQAAAAVKAGvHYDwDgj/8SH0du8POXTi7SngAAAAFSgBrx2A8A4I//Eh9HbvDzl04u0p4AAAAAEAfgAu';
    const input = join(root, 'photo.HEIC');
    writeFileSync(input, Buffer.from(fixture, 'base64'));
    const converted = await convertMedia(input, target, tools);
    const [stream] = streams(converted.path);
    assert.deepEqual([stream.codec_name, stream.width, stream.height], ['mjpeg', 126, 46]);
  },
);

test('rejects malformed media and disguised playlists', async () => {
  const path = join(root, 'broken.mp4');
  writeFileSync(path, 'invalid');
  await assert.rejects(convertMedia(path, target, tools), /Unable to read/);
  const wav = encode('private.wav', audioSource);
  writeFileSync(path, 'ffconcat version 1.0\nfile ' + wav + '\n');
  await assert.rejects(convertMedia(path, target, tools), /Unable to read/);
});

test('cancel before and during conversion removes partial outputs', async () => {
  const path = encode('cancel.flac', audioSource);
  const output = join(root, 'abort');
  const controller = new AbortController();
  await assert.rejects(convertMedia(path, output, { ...tools, signal: AbortSignal.abort() }), {
    name: 'AbortError',
  });
  await assert.rejects(
    convertMedia(path, output, {
      ...tools,
      signal: controller.signal,
      onProgress: (value) => {
        if (value > 0 && value < 1) controller.abort();
      },
    }),
    { name: 'AbortError' },
  );
  assert.deepEqual(readdirSync(output), []);
  assert(existsSync(path));
});
