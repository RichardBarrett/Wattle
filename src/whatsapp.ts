import { BrowserWindow, clipboard, dialog, Menu, session, shell, WebContentsView } from 'electron';
import { HOME, trusted, externalURL, permitted, Preferences } from './policy';

export function createWhatsApp(
  win: BrowserWindow,
  prefs: () => Preferences,
  grant: (changes: Partial<Preferences>) => void,
) {
  const ses = session.fromPartition('persist:whatsapp');
  ses.setSpellCheckerEnabled(true);
  // WhatsApp's version parser treats Wattle/1.0.0 before Chrome as an
  // obsolete browser. Keep Chromium and Electron's actual version tokens.
  ses.setUserAgent(ses.getUserAgent().replace(/ Wattle\/\S+/i, ''));
  const view = new WebContentsView({
    webPreferences: {
      session: ses,
      sandbox: true,
      spellcheck: true,
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      backgroundThrottling: false,
      navigateOnDragDrop: false,
    },
  });
  const page = view.webContents;
  // No preload or JavaScript injection. The unmodified website owns its session.
  ses.setPermissionCheckHandler((wc, perm, origin, details) => {
    if (
      (wc && wc !== page) ||
      !trusted(origin) ||
      (details.embeddingOrigin && !trusted(details.embeddingOrigin))
    )
      return false;
    if (details.requestingUrl && !trusted(details.requestingUrl)) return false;
    return permitted(prefs(), perm, details.mediaType ? [details.mediaType] : []);
  });
  let prompting = false;
  ses.setPermissionRequestHandler((wc, perm, answer, details) => {
    if (wc !== page || !trusted(details.requestingUrl) || !details.isMainFrame || !trusted(page.getURL()))
      return answer(false);
    const types = ('mediaTypes' in details && details.mediaTypes) || [];
    if (permitted(prefs(), perm, types)) return answer(true);
    if (perm !== 'media' || !types.length || prompting || !win.isVisible()) return answer(false);
    prompting = true;
    const missing = types.filter((t) => !permitted(prefs(), perm, [t]));
    const which = missing.map((t) => (t === 'audio' ? 'microphone' : 'camera')).join(' and ');
    void dialog
      .showMessageBox(win, {
        type: 'question',
        title: 'Wattle',
        message: 'Allow WhatsApp Web to use your ' + which + '?',
        detail: 'You can change this in Wattle settings.',
        buttons: ['Cancel', 'Allow'],
        defaultId: 0,
        cancelId: 0,
      })
      .then(({ response }) => {
        if (response !== 1 || page.isDestroyed() || !trusted(page.getURL())) return answer(false);
        grant({
          ...(missing.includes('audio') && { microphone: true }),
          ...(missing.includes('video') && { camera: true }),
        });
        answer(true);
      })
      .catch(() => answer(false))
      .finally(() => {
        prompting = false;
      });
  });
  let opening = false;
  const openOutside = async (address: string) => {
    const url = externalURL(address);
    if (!url || opening || !win.isVisible()) return;
    opening = true;
    try {
      const { response } = await dialog.showMessageBox(win, {
        type: 'question',
        message: 'Open ' + url.host + ' in your browser?',
        detail: url.href.slice(0, 400),
        buttons: ['Cancel', 'Open link'],
        defaultId: 0,
        cancelId: 0,
      });
      if (response === 1) await shell.openExternal(url.href);
    } catch {
      /* no default browser or the window was closed */
    } finally {
      opening = false;
    }
  };
  page.on('will-navigate', (e) => {
    if (trusted(e.url)) return;
    e.preventDefault();
    void openOutside(e.url);
  });
  page.on('will-redirect', (e) => {
    if (e.isMainFrame && !trusted(e.url)) e.preventDefault();
  });
  page.setWindowOpenHandler(({ url }) => {
    if (trusted(url)) void page.loadURL(url).catch(() => {});
    else if (url.startsWith('blob:' + HOME)) page.downloadURL(url);
    else void openOutside(url);
    return { action: 'deny' };
  });
  page.on('context-menu', (_e, p) => {
    // Keep WhatsApp's in-page menus and add native editing where appropriate.
    if (!p.isEditable && !p.selectionText && !p.linkURL) return;
    const items: Electron.MenuItemConstructorOptions[] = [];
    if (p.isEditable && p.misspelledWord) {
      for (const suggestion of p.dictionarySuggestions) {
        items.push({
          label: suggestion.replaceAll('&', '&&'),
          click: () => { if (!page.isDestroyed()) page.replaceMisspelling(suggestion); },
        });
      }
      if (!p.dictionarySuggestions.length) items.push({ label: 'No spelling suggestions', enabled: false });
      const word = p.misspelledWord;
      items.push({
        label: 'Add to dictionary',
        click: () => { if (!page.isDestroyed()) ses.addWordToSpellCheckerDictionary(word); },
      });
      items.push({ type: 'separator' });
    }
    if (p.linkURL && (trusted(p.linkURL) || externalURL(p.linkURL))) {
      items.push({ label: 'Copy link', click: () => clipboard.writeText(p.linkURL) });
    }
    if (p.isEditable) items.push({ label: 'Cut', enabled: p.editFlags.canCut, click: () => page.cut() });
    items.push({ label: 'Copy', enabled: p.editFlags.canCopy, click: () => page.copy() });
    if (p.isEditable)
      items.push(
        { label: 'Paste', click: () => page.paste() },
        { label: 'Select all', click: () => page.selectAll() },
      );
    Menu.buildFromTemplate(items).popup({ window: win });
  });
  return view;
}
