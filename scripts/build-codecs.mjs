import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, copyFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { download, project } from './download.mjs';
const sources=JSON.parse(readFileSync(join(project,'codecs/sources.json'),'utf8'));
const sourceRoot=join(project,'.cache','codec-sources');
mkdirSync(join(sourceRoot,'sources'),{recursive:true});
for (const source of sources) {
  const archive=await download(source.url,source.sha256);
  copyFileSync(archive,join(sourceRoot,'sources',source.archive));
}
copyFileSync(join(project,'codecs/build.sh'),join(sourceRoot,'build.sh'));
copyFileSync(join(project,'codecs/sources.json'),join(sourceRoot,'sources.json'));
writeFileSync(join(sourceRoot,'SHA256SUMS'),sources.map(s=>s.sha256+'  '+s.archive).join('\n')+'\n');
writeFileSync(join(sourceRoot,'README.txt'),'Wattle codec sources\n\nInstall gcc, g++, make, nasm, autoconf, automake, libtool, pkg-config, meson, ninja, tar, gzip and zlib development headers. Run bash build.sh /absolute/path/to/build on x86-64 Linux. This builds FFmpeg, x264, LAME, dav1d and zimg from the accompanying verified sources. Their licence files are inside the archives and copied into the build output. Sources have not been patched.\n');
mkdirSync(join(project,'release'),{recursive:true});
execFileSync('tar',['-czf',join(project,'release','Wattle-codec-sources.tar.gz'),'-C',sourceRoot,'.'],{stdio:'inherit'});
if (!process.argv.includes('--download-only')) {
  execFileSync('bash',[join(sourceRoot,'build.sh'),join(project,'.cache','built-codecs')],{stdio:'inherit'});
}
