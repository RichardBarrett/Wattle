// ImageMagick renders the scalable master with alpha intact; no opaque background.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { project } from './download.mjs';
const assets = join(project, 'assets');
const master = join(assets, 'icon.svg');
const sizes = [16, 22, 24, 32, 48, 64, 128, 256, 512];
const imageMagick = spawnSync('magick',['-version'],{stdio:'ignore'}).status === 0 ? 'magick' : 'convert';
const render = (src, size, out) => execFileSync(imageMagick, [
  '-background', 'none', '-density', '384', src, '-resize', `${size}x${size}`,
  '-depth', '8', '-strip', 'PNG32:' + out,
]);
mkdirSync(join(assets, 'icons'), { recursive: true });
for (const size of sizes) render(master, size, join(assets, 'icons', size + '.png'));
render(master, 512, join(assets, 'icon.png'));
// Unread activity uses the same artwork with a contrasting notification dot.
const unread = join(assets, '.unread.svg');
try {
  writeFileSync(unread, readFileSync(master, 'utf8').replace('</svg>',
    '<circle cx="436" cy="76" r="58" fill="#FFFCF2"/><circle cx="436" cy="76" r="44" fill="#E34B45"/></svg>'));
  render(unread, 64, join(assets, 'unread.png'));
} finally {
  rmSync(unread, { force: true });
}
