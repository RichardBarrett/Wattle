import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  screen,
  shell,
  Tray,
  WebContentsView,
  type IpcMainInvokeEvent,
  type IpcMainEvent,
  type Rectangle,
  type WebContents,
} from 'electron';
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { copyFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { homedir } from 'node:os';
import {
  clampWindow,
  hasShortcut,
  installShortcut,
  isAutostartEnabled,
  Launcher,
  parseUnread,
  setAutostart,
} from './desktop';
import { defaults, HOME, Preferences, sanitise } from './policy';
import { MediaQueue } from './queue';
import { createWhatsApp } from './whatsapp';

app.setName('Wattle');
app.setDesktopName('io.github.richardbarrett.Wattle.desktop');
app.commandLine.appendSwitch('class', 'io.github.richardbarrett.Wattle');
app.enableSandbox();
const root = join(__dirname, '..');
const localPage = pathToFileURL(join(root, 'ui', 'index.html')).href;
const drawerPage = localPage + '?drawer=1';
const icon = join(root, 'assets', 'icon.png');
const saved = join(app.getPath('userData'), 'wattle.json');
const launcher: Launcher = {
  executable: process.env.APPIMAGE || process.execPath,
  icon,
  configDir: process.env.XDG_CONFIG_HOME || join(homedir(), '.config'),
  dataDir: process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'),
};
const codecDir = app.isPackaged
  ? join(process.resourcesPath, 'bin')
  : process.env.WATTLE_CODECS_DIR || join(root, '.cache', 'codecs');

let win: BrowserWindow;
let web: WebContentsView;
let drawer: WebContentsView;
let tooltip: WebContentsView;
let tooltipReady = false;
let tooltipText = "";
let tray: Tray | undefined;
let queue: MediaQueue;
let prefs = { ...defaults };
let panel: 'media' | 'settings' | null = null;
let status: 'connecting' | 'ready' | 'failed' = 'connecting';
let unread = 0;
let quitting = false;
let startingMinimised = false;
let uiReady = false;
let cinematic = false;
let sizeTimer: NodeJS.Timeout | undefined;
let auto = false;
let shortcut = false;
const titleHeight = 54;
const drawerWidth = 360;
const alive = () => win && !win.isDestroyed();
const windowTitle = () => (unread ? '(' + unread + ') ' : '') + 'Wattle — WhatsApp Web';

function restore() {
  const primary = screen.getPrimaryDisplay();
  const displays = [primary, ...screen.getAllDisplays().filter((d) => d.id !== primary.id)].map(
    (d) => d.workArea,
  );
  const { x, y, width, height } = primary.workArea;
  let bounds: Rectangle = {
    x: x + Math.max(0, Math.floor((width - 1260) / 2)),
    y: y + Math.max(0, Math.floor((height - 840) / 2)),
    width: 1260,
    height: 840,
  };
  let maximised = false;
  try {
    const data = JSON.parse(readFileSync(saved, 'utf8'));
    prefs = sanitise(data?.preferences);
    if (data?.bounds && typeof data.bounds === 'object') bounds = data.bounds;
    maximised = data?.maximised === true;
  } catch {
    /* First launch or malformed preferences */
  }
  return { bounds: clampWindow(bounds, displays), maximised };
}
function persist() {
  if (!alive() || win.isMinimized()) return;
  try {
    const data = { preferences: prefs, bounds: win.getNormalBounds(), maximised: win.isMaximized() };
    writeFileSync(saved + '.tmp', JSON.stringify(data), { mode: 0o600 });
    renameSync(saved + '.tmp', saved);
  } catch {
    console.warn('Wattle could not save window preferences.');
  }
}
function saveSoon() {
  clearTimeout(sizeTimer);
  sizeTimer = setTimeout(persist, 450);
}
function announce() {
  if (quitting || !uiReady || !alive() || !queue) return;
  const state = {
    prefs,
    panel,
    status,
    unread,
    files: queue.summary(),
    maximised: win.isMaximized(),
    version: app.getVersion(),
    tray: Boolean(tray),
    packaged: app.isPackaged,
    portable: app.isPackaged && !!process.env.APPIMAGE,
    auto,
    shortcut,
    codecs: existsSync(join(codecDir, 'ffmpeg')) && existsSync(join(codecDir, 'ffprobe')),
  };
  win.webContents.send('wattle:state', state);
  if (drawer && !drawer.webContents.isDestroyed()) drawer.webContents.send('wattle:state', state);
}
function layout() {
  if (!web || !alive()) return;
  const { width, height } = win.getContentBounds();
  const top = cinematic ? 0 : titleHeight;
  web.setBounds({
    x: 0,
    y: top,
    width: Math.max(1, width),
    height: Math.max(1, height - top),
  });
  web.setVisible(status === 'ready');
  if (drawer) {
    drawer.setBounds({x:Math.max(0,width-drawerWidth), y:top, width:Math.min(drawerWidth,width), height:Math.max(1,height-top)});
    drawer.setVisible(Boolean(panel && !cinematic));
  }
  hideTooltip();
}
function toggle(p: typeof panel) {
  if (cinematic) return;
  panel = panel === p ? null : p;
  layout();
  announce();
  if (panel) drawer.webContents.focus();
  else if (status === 'ready') web.webContents.focus();
}
function present() {
  if (!alive()) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  if (!panel && status === 'ready') web.webContents.focus();
}
function updateTray() {
  if (!alive()) return;
  win.setTitle(windowTitle());
  app.setBadgeCount(unread);
  if (!tray) return;
  tray.setToolTip(windowTitle());
  tray.setImage(
    nativeImage.createFromPath(unread ? join(root, 'assets', 'unread.png') : icon).resize({ width: 32 }),
  );
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: unread ? 'Open Wattle (' + unread + ')' : 'Open Wattle', click: present },
      {
        label: 'Prepare media',
        click: () => {
          present();
          if (panel !== 'media') toggle('media');
        },
      },
      {
        label: 'Settings',
        click: () => {
          present();
          if (panel !== 'settings') toggle('settings');
        },
      },
      { type: 'separator' },
      { label: 'Quit Wattle', click: () => app.quit() },
    ]),
  );
}
function change(changes: Partial<Preferences>) {
  const old = prefs;
  prefs = sanitise({ ...prefs, ...changes });
  if (old.theme !== prefs.theme) nativeTheme.themeSource = prefs.theme;
  if (old.zoom !== prefs.zoom) web.webContents.setZoomFactor(prefs.zoom / 100);
  // Revoking access also stops captures in an already running page.
  if ((old.camera && !prefs.camera) || (old.microphone && !prefs.microphone)) connect();
  persist();
  announce();
}
function setStatus(next: typeof status) {
  status = next;
  layout();
  announce();
  if (status === 'ready' && !panel && win.isFocused()) web.webContents.focus();
}
let loadNumber = 0;
function connect() {
  const serial = ++loadNumber;
  setStatus('connecting');
  void web.webContents.loadURL(HOME).catch((error: NodeJS.ErrnoException) => {
    if (serial === loadNumber && !quitting && error.code !== 'ERR_ABORTED') setStatus('failed');
  });
}
function keyBindings(wc: WebContents) {
  wc.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.isAutoRepeat) return;
    if (input.key === 'Escape' && panel && !cinematic) {
      event.preventDefault();
      toggle(null);
      return;
    }
    if (!input.control || input.alt || input.meta) return;
    switch (input.key.toLowerCase()) {
      case 'q':
        app.quit();
        break;
      case 'w':
        win.close();
        break;
      case ',':
        toggle('settings');
        break;
      case 'm':
        toggle('media');
        break;
      case 'r':
        connect();
        break;
      case '=':
      case '+':
        change({ zoom: prefs.zoom + 5 });
        break;
      case '-':
        change({ zoom: prefs.zoom - 5 });
        break;
      case '0':
        change({ zoom: 100 });
        break;
      default:
        return;
    }
    event.preventDefault();
  });
}
function local(event: IpcMainEvent | IpcMainInvokeEvent) {
  return (
    alive() &&
    ((event.sender === win.webContents && event.senderFrame === win.webContents.mainFrame && event.senderFrame.url === localPage) ||
     (drawer && event.sender === drawer.webContents && event.senderFrame === drawer.webContents.mainFrame && event.senderFrame.url === drawerPage))
  );
}
function hideTooltip() {
  tooltipText = '';
  tooltip?.setVisible(false);
}
function showTooltip(event: IpcMainInvokeEvent, data: unknown) {
  if (!tooltip || !tooltipReady || !data || typeof data !== 'object') { hideTooltip(); return; }
  const d = data as {text?: unknown; x?: unknown; y?: unknown};
  if (typeof d.text !== 'string' || d.text.length > 160 || ![d.x,d.y].every(v => typeof v === 'number' && Number.isFinite(v))) return;
  const text = d.text.trim();
  if (!text) { hideTooltip(); return; }
  const inDrawer = event.sender === drawer?.webContents;
  tooltipText = text;
  // Measure the rendered label and its CSS padding in the tooltip's own document.
  void tooltip.webContents.executeJavaScript(`(() => {
    const label = document.getElementById('text');
    label.textContent = ${JSON.stringify(text)};
    return Math.ceil(label.getBoundingClientRect().width) + 4;
  })()`).then((measured: number)=>{
    if (tooltipText !== text || !alive() || !Number.isFinite(measured)) return;
    const {width,height} = win.getContentBounds();
    const tipWidth = Math.max(20, Math.min(340, measured));
    const x = Math.max(2, Math.min(width-tipWidth-2, Number(d.x)+(inDrawer?Math.max(0,width-drawerWidth):0)));
    const y = Math.max(0, Math.min(height-32, Number(d.y)+(inDrawer?titleHeight:0)+4));
    tooltip.setBounds({x:Math.round(x),y:Math.round(y),width:Math.round(tipWidth),height:32});
    tooltip.setVisible(true);
  }).catch(hideTooltip);
}
function setupActions() {
  ipcMain.on('wattle:drag', (e, id) => {
    if (!local(e) || typeof id !== 'string') return;
    const file = queue.file(id);
    if (file && existsSync(file))
      e.sender.startDrag({ file, icon: nativeImage.createFromPath(icon).resize({ width: 48 }) });
  });
  ipcMain.handle('wattle:action', async (e, action, value) => {
    if (!local(e)) throw Error('Unavailable');
    try {
      switch (action) {
        case 'tooltip':
          showTooltip(e, value);
          break;
        case 'ready':
          uiReady = true;
          announce();
          break;
        case 'media':
        case 'settings':
          toggle(action);
          break;
        case 'dismiss':
          toggle(null);
          break;
        case 'reload':
          connect();
          break;
        case 'minimise':
          win.minimize();
          break;
        case 'maximise':
          win.isMaximized() ? win.unmaximize() : win.maximize();
          break;
        case 'close':
          win.close();
          break;
        case 'quit':
          app.quit();
          break;
        case 'prefs':
          if (value && typeof value === 'object') change(value);
          break;
        case 'auto':
          if (!app.isPackaged || typeof value !== 'boolean') return;
          setAutostart(launcher, value);
          auto = isAutostartEnabled(launcher);
          announce();
          break;
        case 'install':
          if (!app.isPackaged || !process.env.APPIMAGE) return;
          installShortcut(launcher);
          shortcut = hasShortcut(launcher);
          announce();
          break;
        case 'choose': {
          const d = await dialog.showOpenDialog(win, {
            title: 'Prepare media',
            buttonLabel: 'Prepare',
            properties: ['openFile', 'multiSelections'],
          });
          if (!d.canceled) queue.enqueue(d.filePaths, value === true ? 'force' : 'auto');
          break;
        }
        case 'drop':
          if (Array.isArray(value?.files))
            queue.enqueue(value.files, value.force === true ? 'force' : 'auto');
          break;
        case 'clear':
          queue.remove();
          break;
        case 'remove':
          if (typeof value === 'string' && value) queue.remove(value);
          break;
        case 'reveal': {
          const file = queue.file(value);
          if (!file || !existsSync(file)) throw Error('File no longer available.');
          shell.showItemInFolder(file);
          break;
        }
        case 'save': {
          const file = queue.file(value);
          if (!file) return;
          const d = await dialog.showSaveDialog(win, {
            title: 'Save a copy',
            defaultPath: join(app.getPath('downloads'), basename(file)),
            buttonLabel: 'Save copy',
          });
          if (d.canceled || !d.filePath) return;
          if (resolve(file) === resolve(d.filePath)) throw Error('Choose a different location for the copy.');
          await copyFile(file, d.filePath);
          return { notice: 'Copy saved' };
        }
      }
    } catch (error) {
      announce();
      return { problem: error instanceof Error ? error.message : 'Action unavailable.' };
    }
  });
}

function start() {
  const { bounds, maximised } = restore();
  nativeTheme.themeSource = prefs.theme;
  Menu.setApplicationMenu(null);
  auto = isAutostartEnabled(launcher);
  if (auto) setAutostart(launcher, true);
  shortcut = hasShortcut(launcher);
  win = new BrowserWindow({
    ...bounds,
    minWidth: Math.min(820, bounds.width),
    minHeight: Math.min(580, bounds.height),
    icon,
    show: false,
    frame: false,
    title: windowTitle(),
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#101c1b' : '#f8faf8',
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      nodeIntegration: false,
      sandbox: true,
      contextIsolation: true,
      navigateOnDragDrop: false,
      webviewTag: false,
    },
  });
  if (maximised) win.maximize();
  win.on('page-title-updated', (e) => e.preventDefault());
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('render-process-gone', () => {
    if (!quitting) {
      uiReady = false;
      void win.loadURL(localPage);
    }
  });
  queue = new MediaQueue(join(app.getPath('userData'), 'PreparedMedia'), codecDir, announce);
  web = createWhatsApp(win, () => prefs, change);
  win.contentView.addChildView(web);
  drawer = new WebContentsView({webPreferences:{preload:join(__dirname,'preload.js'),sandbox:true,contextIsolation:true,nodeIntegration:false,navigateOnDragDrop:false}});
  win.contentView.addChildView(drawer);
  drawer.setVisible(false);
  drawer.webContents.on('will-navigate',e=>e.preventDefault());
  drawer.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  drawer.webContents.on('did-finish-load',announce);
  keyBindings(drawer.webContents);
  tooltip = new WebContentsView({webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
  tooltip.setBackgroundColor('#00000000');
  win.contentView.addChildView(tooltip);
  tooltip.setVisible(false);
  tooltip.webContents.on('will-navigate',e=>e.preventDefault());
  tooltip.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  tooltip.webContents.on('did-finish-load',()=>{tooltipReady=true;});
  void tooltip.webContents.loadURL(pathToFileURL(join(root,'ui','tooltip.html')).href);
  void drawer.webContents.loadURL(drawerPage);
  layout();
  setupActions();
  const page = web.webContents;
  keyBindings(win.webContents);
  keyBindings(page);
  page.on('dom-ready', () => {
    page.setZoomFactor(prefs.zoom / 100);
    setStatus('ready');
  });
  page.on('did-fail-load', (_event, code, _desc, _url, mainFrame) => {
    if (mainFrame && code !== -3 && !quitting) setStatus('failed');
  });
  page.on('render-process-gone', () => {
    if (!quitting) setStatus('failed');
  });
  page.on('did-finish-load', () => {
    unread = parseUnread(page.getTitle());
    updateTray(); announce();
  });
  page.on('page-title-updated', (_event, title) => {
    const count = parseUnread(title);
    if (count !== unread) {
      unread = count;
      updateTray();
      announce();
    }
  });
  page.on('enter-html-full-screen', () => {
    cinematic = true;
    layout();
  });
  page.on('leave-html-full-screen', () => {
    cinematic = false;
    layout();
  });
  try {
    tray = new Tray(nativeImage.createFromPath(icon).resize({ width: 32 }));
    tray.on('click', present);
    updateTray();
  } catch {
    tray = undefined;
  }
  win.on('resize', () => {
    layout();
    saveSoon();
  });
  win.on('focus', () => {
    if (!web.webContents.isDestroyed()) unread = parseUnread(web.webContents.getTitle());
    updateTray(); announce();
  });
  win.on('move', saveSoon);
  win.on('blur', hideTooltip);
  win.on('maximize', () => {
    announce();
    saveSoon();
  });
  win.on('unmaximize', () => {
    announce();
    saveSoon();
  });
  win.on('restore', () => { startingMinimised = false; });
  win.on('minimize', () => {
    if (prefs.minimiseToTray && tray && !startingMinimised) win.hide();
  });
  win.on('close', (event) => {
    persist();
    if (prefs.closeToTray && tray && !quitting) {
      event.preventDefault();
      win.hide();
    } else if (!quitting) {
      event.preventDefault();
      app.quit();
    }
  });
  win.on('closed', () => {
    if (!page.isDestroyed()) page.close();
    for (const v of [drawer,tooltip]) if(v && !v.webContents.isDestroyed()) v.webContents.close();
  });
  win.once('ready-to-show', () => {
    const startup = process.argv.includes('--startup') || process.argv.includes('--hidden');
    if (process.argv.includes('--minimised') || (startup && prefs.startMinimised)) {
      startingMinimised = true;
      win.showInactive();
      setTimeout(() => { if (alive() && startingMinimised) win.minimize(); }, 200);
    } else if (!process.argv.includes('--hidden') || !tray) present();
  });
  void win.loadURL(localPage);
  connect();
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => present());
  app.on('activate', () => present());
  app.on('before-quit', () => {
    quitting = true;
    app.setBadgeCount(0);
    clearTimeout(sizeTimer);
    persist();
  });
  app.on('will-quit', () => {
    queue?.close();
    tray?.destroy();
  });
  app.on('window-all-closed', () => app.quit());
  void app
    .whenReady()
    .then(start)
    .catch((error) => {
      dialog.showErrorBox('Wattle could not open', String(error));
      app.quit();
    });
}
