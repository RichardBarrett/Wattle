// Export only Git-tracked source. Never archive the working directory because
// development profiles and linked account data may exist in ignored folders.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { project } from './download.mjs';

const run = (args) => execFileSync('git', args, {cwd:project,encoding:'utf8'}).trim();
const version = JSON.parse(readFileSync(join(project,'package.json'),'utf8')).version;
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Expected a stable numeric version.');
const paths = run(['ls-tree','-r','--name-only','HEAD']).split('\n');
const denied = /(^|\/)(?:node_modules|\.cache|dist|release|Partitions|IndexedDB|Local Storage|Session Storage|Cookies|Login Data|\.env(?:\..*)?|.*\.(?:AppImage|rpm|deb|pem|key|flatpak))($|\/)/i;
if (paths.some(p=>denied.test(p))) throw Error('Git contains a private or generated file.');
for (const required of ['LICENSE','PRIVACY.md','src/main.ts','package-lock.json']) {
  if (!paths.includes(required)) throw Error('Missing tracked source file ' + required);
}
if (process.argv.includes('--check')) {
  console.log('Tracked files pass source-distribution checks.');
} else {
  if (run(['status','--porcelain'])) throw Error('Commit or set aside all changes before creating a source archive.');
  const folder=join(project,'release');
  mkdirSync(folder,{recursive:true});
  const file='Wattle-'+version+'-source.tar.gz';
  execFileSync('git',['archive','--format=tar.gz','--prefix=Wattle/','--output='+join(folder,file),'HEAD'],{cwd:project});
  const hash=createHash('sha256').update(readFileSync(join(folder,file))).digest('hex');
  writeFileSync(join(folder,'SOURCE-SHA256SUMS'),hash+'  '+file+'\n');
  console.log('Created '+file+' from '+run(['rev-parse','HEAD']));
}
