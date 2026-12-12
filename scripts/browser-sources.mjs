import { execFileSync } from 'node:child_process';
import { mkdirSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { download, project } from './download.mjs';
if (JSON.parse(readFileSync(join(project,'package.json'),'utf8')).devDependencies.electron !== '45.7.0') {
  throw Error('Update browser source pins to match the selected Electron version.');
}
const sources=[
  ['electron-v45.7.0.tar.gz','https://codeload.github.com/electron/electron/tar.gz/refs/tags/v45.7.0','096927876741f813e22322050dac1088902212a350bb47029f3d53e9569d81a0'],
  ['chromium-ffmpeg.tar.gz','https://chromium.googlesource.com/chromium/third_party/ffmpeg/+archive/9db86ce5b5b454dfc96c435f9f0723012980c37f.tar.gz','a33aae89f3eb9427e41b3d180f261e7c2043baaf18dfca8dfb6fd6c8049e3e95'],
  ['chromium-build.tar.gz','https://chromium.googlesource.com/chromium/src/+archive/156.0.8078.129/build.tar.gz','fb4ee3287103f56c3701a305fb6afc110ad604a749bf41ddbbcbc1acc69e3ab6'],
];
const root=join(project,'.cache','browser-sources');
mkdirSync(root,{recursive:true});
for(const [name,url,sha] of sources) copyFileSync(await download(url,sha),join(root,name));
writeFileSync(join(root,'SHA256SUMS'),sources.map(([name,,sha])=>sha+'  '+name).join('\n')+'\n');
writeFileSync(join(root,'README.txt'),`Browser component sources\n\nThe executable packages use the unmodified official Electron 45.7.0 build. Electron's DEPS pins Chromium 156.0.8078.129. That Chromium version's DEPS pins third_party/ffmpeg to 9db86ce5b5b454dfc96c435f9f0723012980c37f. These sources include Electron patches, FFmpeg sources and Chromium-specific codec build configurations, plus Chromium build scripts. No Wattle-specific patches are applied.\n\nElectron build documentation is in the electron archive under docs/development/build-instructions-gn.md. Follow it with the pinned Electron tag and its DEPS for a full browser rebuild. The browser's FFmpeg shared library can be rebuilt with the Chromium FFmpeg scripts and generated configurations in the ffmpeg archive. The package includes Electron's LICENSE and LICENSES.chromium.html, covering components and their respective terms.\n\nThe separate command-line media converter has its own Wattle-codec-sources.tar.gz archive.\n`);
mkdirSync(join(project,'release'),{recursive:true});
execFileSync('tar',['-czf',join(project,'release','Wattle-browser-sources.tar.gz'),'-C',root,'.'],{stdio:'inherit'});
