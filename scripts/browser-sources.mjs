import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { download, project } from './download.mjs';
if (JSON.parse(readFileSync(join(project,'package.json'),'utf8')).devDependencies.electron !== '45.7.0') {
  throw Error('Update browser source pins to match the selected Electron version.');
}
const sources=[
  ['electron-v45.7.0.tar.gz','https://codeload.github.com/electron/electron/tar.gz/refs/tags/v45.7.0','096927876741f813e22322050dac1088902212a350bb47029f3d53e9569d81a0'],
  ['chromium-ffmpeg.tar.gz','https://chromium.googlesource.com/chromium/third_party/ffmpeg/+archive/9db86ce5b5b454dfc96c435f9f0723012980c37f.tar.gz','tree:92494155280ad804b8f3da29425fb0b32b6c27e4'],
  ['chromium-build.tar.gz','https://chromium.googlesource.com/chromium/src/+archive/156.0.8078.129/build.tar.gz','tree:814338fcb703b6bbd44e589168517896862fe17a'],
];
sources.push(
  ['appimage-runtime.tar.gz','https://codeload.github.com/AppImage/type2-runtime/tar.gz/refs/tags/20251108','4c4f6df4647c9f01f871d7edd3716d8aeeffda9d22ffbebe3fccd95a6ab52c95'],
  ['fuse-3.15.0.tar.xz','https://github.com/libfuse/libfuse/releases/download/fuse-3.15.0/fuse-3.15.0.tar.xz','70589cfd5e1cff7ccd6ac91c86c01be340b227285c5e200baa284e401eea2ca0'],
  ['squashfuse-0.5.2.tar.gz','https://github.com/vasi/squashfuse/archive/0.5.2.tar.gz','db0238c5981dabbd80ee09ae15387f390091668ca060a7bc38047912491443d3']
);
const root=join(project,'.cache','browser-sources');
mkdirSync(root,{recursive:true});
// Gitiles archives embed variable gzip timestamps. Verify their full Git tree
// instead of an unstable compressed-byte checksum. This includes file modes.
const sums=[];
for(const [name,url,expected] of sources) {
  const dest=join(root,name);
  if (!expected.startsWith('tree:')) copyFileSync(await download(url,expected),dest);
  else {
    execFileSync('curl',['--disable','--proto','=https','--fail','--silent','--show-error','--location','--retry','3','-o',dest,url],{stdio:'inherit'});
    const check=mkdtempSync(join(root,'.verify-'));
    try {
      execFileSync('tar',['-xzf',dest,'-C',check]);
      const git=args=>execFileSync('git',['-C',check,...args],{encoding:'utf8'}).trim();
      git(['init','-q','--object-format=sha1']);
      git(['-c','core.autocrlf=false','add','-f','.']);
      if (git(['write-tree']) !== expected.slice(5)) throw Error('Unexpected source tree in '+name);
    } finally {rmSync(check,{recursive:true,force:true});}
  }
  sums.push(createHash('sha256').update(readFileSync(dest)).digest('hex')+'  '+name);
}
writeFileSync(join(root,'SHA256SUMS'),sums.join('\n')+'\n');
writeFileSync(join(root,'README.txt'),`Browser component sources\n\nThe executable packages use the unmodified official Electron 45.7.0 build. Electron's DEPS pins Chromium 156.0.8078.129. That Chromium version's DEPS pins third_party/ffmpeg to 9db86ce5b5b454dfc96c435f9f0723012980c37f. These sources include Electron patches, FFmpeg sources and Chromium-specific codec build configurations, plus Chromium build scripts. No Wattle-specific patches are applied.\n\nElectron build documentation is in the electron archive under docs/development/build-instructions-gn.md. Follow it with the pinned Electron tag and its DEPS for a full browser rebuild. The browser's FFmpeg shared library can be rebuilt with the Chromium FFmpeg scripts and generated configurations in the ffmpeg archive. The package includes Electron's LICENSE and LICENSES.chromium.html, covering components and their respective terms.\n\nThe portable package also uses the unmodified AppImage type 2 runtime 20251108. Its original source and scripts, the libfuse 3.15.0 source and squashfuse 0.5.2 source are included. The runtime archive includes its libfuse patch and build instructions in BUILD.md. Wattle applies no runtime patches. The package includes assets/AppImage-LICENSE.txt. The separate command-line media converter has its own Wattle-codec-sources.tar.gz archive.\n`);
mkdirSync(join(project,'release'),{recursive:true});
execFileSync('tar',['-czf',join(project,'release','Wattle-browser-sources.tar.gz'),'-C',root,'.'],{stdio:'inherit'});
