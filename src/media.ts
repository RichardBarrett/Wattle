import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { lstat, mkdir, mkdtemp, open, rm, stat } from 'node:fs/promises';
import { join, parse, resolve } from 'node:path';

export interface MediaOptions {
  ffmpeg: string;
  ffprobe: string;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
  mode?: 'auto' | 'force';
}

export interface MediaResult {
  path: string;
  converted: boolean;
  kind: 'video' | 'audio' | 'image' | 'document';
  reason: string;
}

const images = new Set('jpg jpeg jfif png gif webp heic heif avif bmp tif tiff jxl apng'.split(' '));
const media = new Set([
  ...images,
  ...'mp4 mov mkv webm avi m4v 3gp 3g2 flv mpg mpeg ts mts m2ts wmv ogv vob h264 hevc h265'.split(' '),
  ...'mp3 aac m4a m4b ogg oga opus flac wav wave wma aiff aif amr ac3 caf ape mka'.split(' '),
]);

// Only parse single-file formats. Exclude playlists, concat scripts, image
// sequences and network protocols even when the file has a media extension.
const inputFlags = [
  '-protocol_whitelist',
  'file',
  '-format_whitelist',
  [
    'mov,matroska,avi,flv,mpeg,mpegts,asf,m4v,h264,hevc',
    'mp3,aac,ogg,flac,wav,aiff,amr,ac3,caf,ape',
    'jpeg_pipe,jpeg_mpf,png_pipe,webp_pipe,gif,gif_pipe,bmp_pipe,tiff_pipe,jpegxl_pipe',
    'apng,webp_anim,jpegxl_anim',
  ].join(','),
];

interface Stream {
  index: number;
  codec_name: string;
  codec_type: string;
  pix_fmt?: string;
  color_transfer?: string;
  color_space?: string;
  color_primaries?: string;
  channels?: number;
  sample_rate?: string;
  disposition?: { attached_pic?: number };
}
interface Probe {
  format: { format_name: string; duration?: string };
  streams: Stream[];
}

function checkAbort(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException('Conversion cancelled.', 'AbortError');
}

// Keep the file open across probe and conversion. Handing off an inherited
// descriptor also prevents a path like photo%03d.png being treated as a pattern.
function run(
  binary: string,
  args: string[],
  signal?: AbortSignal,
  fd?: number,
  progress?: (us: number) => void,
): Promise<string> {
  checkAbort(signal);
  return new Promise((accept, reject) => {
    const child = spawn(binary, ['-hide_banner', '-loglevel', 'error', ...args], {
      stdio: ['ignore', 'pipe', 'pipe', fd ?? 'ignore'],
    });
    const stop = () => {
      child.kill('SIGKILL');
    };
    signal?.addEventListener('abort', stop, { once: true });
    let output = '',
      errors = '',
      failure = '';
    const timer = setTimeout(
      () => {
        failure = 'Media processing timed out.';
        stop();
      },
      progress ? 60 * 60_000 : 30_000,
    );
    child.on('error', () => {
      failure = 'Could not start the media tools. Check your FFmpeg installation.';
    });
    child.stderr!.on('data', (chunk) => {
      errors = (errors + chunk).slice(-4096);
    });
    child.stdout!.on('data', (chunk) => {
      output += chunk;
      if (progress) {
        const lines = output.split('\n');
        output = lines.pop()!;
        for (const line of lines) {
          if (line.startsWith('out_time_us=')) progress(Number(line.slice(12)));
        }
      }
      if (output.length > 1024 * 1024) {
        failure = 'The file has too many media streams.';
        stop();
      }
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      if (signal?.aborted) reject(new DOMException('Conversion cancelled.', 'AbortError'));
      else if (failure) reject(new Error(failure));
      else if (code === 0) accept(output);
      else if (errors.includes('No space left'))
        reject(new Error('Not enough disk space for a converted copy.'));
      else reject(new Error('Unable to read or convert this file. Try sending the original as a document.'));
    });
  });
}

async function h264Encoder(options: MediaOptions) {
  const encoders = await run(options.ffmpeg, ['-encoders'], options.signal);
  if (/\blibx264\b/.test(encoders)) return ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21'];
  if (/\blibopenh264\b/.test(encoders)) return ['-c:v', 'libopenh264', '-b:v', '4M'];
  throw new Error('FFmpeg needs an H.264 encoder. Install the Wattle codec bundle.');
}

function videoFilter(video: Stream): string {
  const resize =
    "scale='min(1920,iw)':'min(1920,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2";
  // Phone HDR footage needs a transfer-function change as well as a bit-depth
  // change. Only apply this when the source has complete HDR colour metadata.
  if (
    video.color_space === 'bt2020nc' &&
    video.color_primaries === 'bt2020' &&
    (video.color_transfer === 'smpte2084' || video.color_transfer === 'arib-std-b67')
  ) {
    return (
      resize +
      ',zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,' +
      'tonemap=tonemap=mobius:desat=2,zscale=t=bt709:m=bt709:r=tv:dither=ordered,format=yuv420p'
    );
  }
  return resize;
}

export async function convertMedia(
  input: string,
  outputDir: string,
  options: MediaOptions,
): Promise<MediaResult> {
  const { signal, onProgress, mode = 'auto' } = options;
  checkAbort(signal);
  const info = await lstat(input);
  if (!info.isFile() || !info.size) throw new Error('Choose a regular, non-empty file.');
  const parsed = parse(input);
  const ext = parsed.ext.slice(1).toLowerCase();
  const original = (kind: MediaResult['kind'], reason: string): MediaResult => {
    checkAbort(signal);
    onProgress?.(1);
    return { kind, path: input, converted: false, reason };
  };
  if (!media.has(ext)) return original('document', 'Original document');
  const file = await open(input, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  let folder: string | undefined;
  try {
    const opened = await file.stat();
    if (opened.ino !== info.ino || opened.dev !== info.dev || !opened.isFile()) {
      throw new Error('The selected file changed. Please choose it again.');
    }
    const probe: Probe = JSON.parse(
      await run(
        options.ffprobe,
        [
          ...inputFlags,
          '-show_entries',
          'format=duration,format_name:stream=index,codec_type,codec_name,pix_fmt,channels,sample_rate,' +
            'color_transfer,color_space,color_primaries:stream_disposition=attached_pic',
          '-of',
          'json',
          '/proc/self/fd/3',
        ],
        signal,
        file.fd,
      ),
    );
    const video = probe.streams?.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
    const audio = probe.streams?.find((s) => s.codec_type === 'audio');
    const format = probe.format?.format_name;
    const auto = mode === 'auto';
    let kind: MediaResult['kind'], suffix: string, reason: string, args: string[];
    if (images.has(ext) && video && auto && ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) {
      return original('image', 'Original image');
    }
    const animated = ['gif', 'apng', 'webp_anim', 'jpegxl_anim'].includes(format);
    if (images.has(ext) && video && !animated) {
      kind = 'image';
      const png =
        /^(?:rgba|bgra|yuva|gbrap|pal8|ya)/.test(video.pix_fmt ?? '') || ['png', 'webp'].includes(ext);
      suffix = png ? 'png' : 'jpg';
      reason = png ? 'PNG copy' : 'JPEG copy';
      // Let FFmpeg assemble the primary image, including all tiles in a HEIC grid.
      args = [
        '-an',
        '-frames:v',
        '1',
        '-update',
        '1',
        ...(png ? ['-c:v', 'png'] : ['-c:v', 'mjpeg', '-q:v', '2']),
      ];
    } else if (video) {
      kind = 'video';
      const copyVideo = auto && video.codec_name === 'h264' && video.pix_fmt === 'yuv420p';
      const copyAudio =
        !audio ||
        (auto &&
          audio.codec_name === 'aac' &&
          Number(audio.channels) <= 2 &&
          Number(audio.sample_rate) <= 48000);
      if (copyVideo && copyAudio && ext === 'mp4' && format.includes('mp4')) {
        return original(kind, 'Original MP4');
      }
      suffix = 'mp4';
      reason =
        copyVideo && copyAudio
          ? 'MP4 copy without re-encoding'
          : 'MP4 copy with H.264' + (audio ? ' and AAC' : '');
      args = ['-map', '0:' + video.index];
      if (copyVideo) args.push('-c:v', 'copy');
      else
        args.push(
          ...(await h264Encoder(options)),
          '-threads',
          '4',
          '-pix_fmt',
          'yuv420p',
          '-vf',
          videoFilter(video),
        );
      if (audio)
        args.push(
          '-map',
          '0:' + audio.index,
          ...(copyAudio ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2']),
        );
      args.push('-movflags', '+faststart');
    } else if (audio) {
      kind = 'audio';
      if (
        auto &&
        ((ext === 'mp3' && audio.codec_name === 'mp3') ||
          (['aac', 'm4a'].includes(ext) &&
            audio.codec_name === 'aac' &&
            Number(audio.channels) <= 2 &&
            Number(audio.sample_rate) <= 48000))
      )
        return original(kind, 'Original audio');
      suffix = 'mp3';
      reason = 'MP3 copy';
      args = ['-map', '0:' + audio.index, '-c:a', 'libmp3lame', '-q:a', '2', '-ar', '44100', '-ac', '2'];
    } else {
      throw new Error('The file contains no playable audio or video.');
    }

    const root = resolve(outputDir);
    await mkdir(root, { recursive: true, mode: 0o700 });
    folder = await mkdtemp(join(root, 'wattle-'));
    const stem = parsed.name.replace(/[\x00-\x1f\x7f/\\%]/g, '_').trim();
    const path = join(folder, (Array.from(stem).slice(0, 60).join('') || 'media') + '.' + suffix);
    const duration = Number(probe.format.duration) * 1_000_000;
    let fraction = 0;
    onProgress?.(0);
    await run(
      options.ffmpeg,
      [
        '-nostdin',
        '-n',
        '-xerror',
        '-abort_on',
        'empty_output',
        '-progress',
        'pipe:1',
        ...inputFlags,
        '-threads',
        kind === 'image' ? '1' : '4',
        '-i',
        '/proc/self/fd/3',
        '-map_metadata',
        '-1',
        '-map_chapters',
        '-1',
        ...args,
        path,
      ],
      signal,
      file.fd,
      (us) => {
        if (duration > 0 && us / duration > fraction) {
          fraction = Math.min(0.99, us / duration);
          onProgress?.(fraction);
        }
      },
    );
    if (!(await stat(path)).size) throw new Error('The converted file is empty.');
    checkAbort(signal);
    onProgress?.(1);
    return { kind, path, converted: true, reason };
  } catch (error) {
    if (folder) await rm(folder, { recursive: true, force: true });
    throw error;
  } finally {
    await file.close();
  }
}
