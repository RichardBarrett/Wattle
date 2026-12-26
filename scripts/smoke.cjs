// Run under Xvfb in CI, using a fresh profile with no account.
const {app,BrowserWindow}=require('electron');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const profile=mkdtempSync(join(tmpdir(),'wattle-smoke-'));
app.setPath('userData',profile);
app.on('quit',()=>rmSync(profile,{recursive:true,force:true}));
require('../dist/main.js');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
  let win;
  for(let i=0;i<80;i++){
    win=BrowserWindow.getAllWindows()[0];
    if(win?.isVisible()) break;
    await delay(100);
  }
  assert(win?.isVisible(),'Application window should be visible');
  const ui=win.webContents;
  const page=win.contentView.children[0].webContents;
  assert(await ui.executeJavaScript('typeof window.wattle === "object"'));
  await ui.executeJavaScript('document.querySelector("#media").click()');
  await delay(250);
  assert.equal(await ui.executeJavaScript('state.panel'),'media');
  await ui.executeJavaScript('document.querySelector("#settings").click()');
  await delay(250);
  assert.equal(await ui.executeJavaScript('state.panel'),'settings');
  assert.equal(page.getLastWebPreferences().nodeIntegration,false);
  assert.equal(page.getLastWebPreferences().sandbox,true);
  assert.equal(page.session.isSpellCheckerEnabled(),true);
  assert.equal(page.getLastWebPreferences().preload,undefined);
  console.log('Desktop window, local bridge, panels and remote isolation passed.');
  app.quit();
}).catch(e=>{console.error(e);app.exit(1)});
setTimeout(()=>app.exit(2),20000).unref();
