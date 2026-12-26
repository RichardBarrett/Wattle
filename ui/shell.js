'use strict';
const $ = (q) => document.querySelector(q);
const all = (q) => document.querySelectorAll(q);
const paths = {
  tools: 'M17 9V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h5M3 15l4-4 4 4 2-2M8 7a1 1 0 1 1-2 0 1 1 0 1 1 2 0Zm7 5 .5-1h3l.5 1 1 .6 1.2-.1 1.5 2.6-.7 1v1.2l.7 1-1.5 2.6-1.2-.1-1 .6-.5 1h-3l-.5-1-1-.6-1.2.1-1.5-2.6.7-1v-1.2l-.7-1 1.5-2.6 1.2.1ZM19 16.8a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  media:
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 17l5-5 3 3 5-6 5 6M9 8a1.4 1.4 0 1 1-2.8 0A1.4 1.4 0 1 1 9 8Z',
  settings:
    'M10 2h4l.7 2.4 2.2 1.3 2.4-.6 2 3.5-1.7 1.9v3l1.7 1.9-2 3.5-2.4-.6-2.2 1.3L14 22h-4l-.7-2.4-2.2-1.3-2.4.6-2-3.5 1.7-1.9v-3L2.7 8.6l2-3.5 2.4.6 2.2-1.3ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  reload: 'M20 10a8.2 8.2 0 1 0-.5 6M20.5 4v6H15',
  close: 'M5 5l14 14M5 19 19 5',
  maximise: 'M5 5h14v14H5Z',
  restore: 'M4 8h12v12H4ZM8 8V4h12v12h-4',
  minus: 'M5 12h14',
  plus: 'M5 12h14M12 5v14',
  screen: 'M3 4h18v13H3ZM8 21h8M12 17v4',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5',
  moon: 'M20 14.5a8.8 8.8 0 0 1-10.5-11 9 9 0 1 0 10.5 11Z',
  ready: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM8 12l3 3 5-6',
  wait: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM12 6v6l4 2',
  error: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM12 7v6m0 4v.1',
  save: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  folder: 'M2 19V5a1 1 0 0 1 1-1h6l3 3h8a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1ZM2 11h19',
};
function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function icon(name) {
  const i = el('i');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.8',
    'stroke-linejoin': 'round',
    'stroke-linecap': 'round',
    'aria-hidden': 'true',
  }))
    svg.setAttribute(k, v);
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  i.append(svg);
  return i;
}
all('i[data-icon]').forEach((i) => i.replaceWith(icon(i.dataset.icon)));
all('button').forEach(b => {if (!b.textContent.trim() && b.querySelector('i')) b.classList.add('icon-button');});

const drawerMode = new URLSearchParams(location.search).has('drawer');
if (drawerMode) document.documentElement.dataset.drawer = 'true';
function installTooltip(button) {
  button.dataset.tooltip = button.title;
  button.removeAttribute('title');
  const show = () => {
    const label = button.dataset.tooltip?.trim();
    if (!label || button.disabled) return;
    const box = button.getBoundingClientRect();
    window.wattle.action('tooltip', {text:label, x:box.x, y:box.bottom}).catch(()=>{});
  };
  const hide = () => window.wattle.action('tooltip', null).catch(()=>{});
  button.addEventListener('mouseenter', show);
  button.addEventListener('mouseleave', hide);
  button.addEventListener('focus', () => {if(button.matches(':focus-visible'))show();});
  button.addEventListener('blur', hide);
  button.addEventListener('click', hide);
}
all('[title]').forEach(installTooltip);
window.addEventListener('blur', () => window.wattle.action('tooltip', null).catch(()=>{}));
let state, toastTimer;
function notice(message) {
  if (!message) return;
  const toast = $('#toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 4400);
}
function feedback(response) {
  notice(response?.notice || response?.problem);
}
function act(key, value) {
  return window.wattle
    .action(key, value)
    .then(feedback)
    .catch(() => notice('Could not complete this action.'));
}
for (const b of all('[data-action]')) b.onclick = () => act(b.dataset.action);
for (const b of all('button[data-accent]')) b.onclick = () => act('prefs', { accent: b.dataset.accent });
for (const b of all('[data-theme]')) b.onclick = () => act('prefs', { theme: b.dataset.theme });
for (const b of all('[data-zoom]'))
  b.onclick = () => act('prefs', { zoom: +b.dataset.zoom ? state.prefs.zoom + +b.dataset.zoom : 100 });
for (const b of all('[data-pref]'))
  b.onchange = () =>
    b.dataset.pref === 'auto' ? act('auto', b.checked) : act('prefs', { [b.dataset.pref]: b.checked });
$('#drop').onclick = () => act('choose', $('#force').checked);

let depth = 0;
const dragFiles = (e) => e.dataTransfer?.types.includes('Files');
window.addEventListener('dragenter', (e) => {
  if (!dragFiles(e)) return;
  e.preventDefault();
  depth++;
  document.body.classList.add('dragging');
});
window.addEventListener('dragleave', () => {
  depth = Math.max(0, depth - 1);
  if (!depth) document.body.classList.remove('dragging');
});
window.addEventListener('dragover', (e) => {
  e.preventDefault();
  if (dragFiles(e)) e.dataTransfer.dropEffect = 'copy';
});
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  depth = 0;
  document.body.classList.remove('dragging');
  if (!e.isTrusted || !e.dataTransfer?.files.length) return;
  const files = Array.from(e.dataTransfer.files);
  const force = $('#force').checked;
  if (state.panel !== 'media') await act('media');
  window.wattle
    .drop(files, force)
    .then(feedback)
    .catch(() => notice('Drop local files from your file manager.'));
});

function button(label, glyph, action, id, showText = true) {
  const b = el('button');
  b.title = label;
  b.setAttribute('aria-label', label);
  b.append(icon(glyph));
  if (showText) b.append(label);
  b.onclick = () => act(action, id);
  return b;
}
function fileCard(f) {
  const row = el('div', null, 'file ' + f.status);
  const ready = f.status === 'ready';
  row.append(icon(ready ? 'ready' : f.status === 'error' ? 'error' : 'wait'));
  const info = el('div', null, 'info');
  const name = el('b', f.name);
  name.title = f.source === f.name ? f.name : f.source + ' → ' + f.name;
  info.append(name);
  if (ready) {
    row.draggable = true;
    row.title = 'Drag into a chat';
    row.ondragstart = (e) => {
      e.preventDefault();
      if (e.isTrusted) window.wattle.drag(f.id);
    };
    const size =
      f.bytes < 1024 * 1024
        ? Math.max(1, Math.round(f.bytes / 1024)) + ' KB'
        : (f.bytes / 1048576).toFixed(1) + ' MB';
    info.append(el('small', f.reason + ' · ' + size));
    if (f.bytes > 2000000000) info.append(el('small', 'This file exceeds 2 GB.', 'warning'));
    else if (f.bytes > 64000000) info.append(el('small', 'If too large, attach as a document.'));
    const actions = el('div', null, 'controls');
    actions.append(
      button('Save copy', 'save', 'save', f.id),
      button('Show in folder', 'folder', 'reveal', f.id),
    );
    info.append(actions);
  } else {
    info.append(
      el('small', f.reason + (f.progress && f.status === 'working' ? ' · ' + f.progress + '%' : '')),
    );
    if (f.status === 'working') {
      const progress = el('progress');
      progress.max = 100;
      if (f.progress) progress.value = f.progress;
      info.append(progress);
    }
  }
  row.append(
    info,
    button(['working', 'queued'].includes(f.status) ? 'Cancel' : 'Remove', 'close', 'remove', f.id, false),
  );
  row.querySelectorAll('[title]').forEach(installTooltip);
  return row;
}
function paint(s) {
  const previous = state;
  state = s;
  document.documentElement.dataset.accent = s.prefs.accent || 'green';
  for (const b of all('button[data-accent]')) b.setAttribute('aria-pressed', String(b.dataset.accent === s.prefs.accent));
  if (previous?.panel !== s.panel) {
    $('aside').hidden = !s.panel;
    $('#toast').hidden = true;
    $('.heading h1').textContent = s.panel === 'media' ? 'Prepare media' : 'Settings';
    for (const key of ['media', 'settings']) {
      $('#' + key).setAttribute('aria-pressed', String(key === s.panel));
      $('#' + key + 'Panel').hidden = key !== s.panel;
    }
  }
  if (previous?.status !== s.status) {
    const failed = s.status === 'failed';
    $('#status').textContent = failed ? 'Can’t reach WhatsApp Web' : 'Opening WhatsApp Web';
    $('.loader').hidden = failed;
    $('#loading p').hidden = !failed;
    $('#loading button').hidden = !failed;
  }
  if (previous?.maximised !== s.maximised) {
    const b = $('#maximise');
    b.dataset.tooltip = s.maximised ? 'Restore' : 'Maximise';
    b.setAttribute('aria-label', b.dataset.tooltip);
    b.replaceChildren(icon(s.maximised ? 'restore' : 'maximise'));
  }
  $('#count').hidden = !s.unread;
  $('#count').textContent = s.unread > 999 ? '999+' : s.unread;
  $('#busy').hidden = !s.files.some((f) => f.status === 'working');
  $('#needTools').hidden = s.codecs;
  $('#startup').hidden = !s.packaged;
  $('#startupMinimised').hidden = !s.packaged;
  $('#install').hidden = !s.portable || s.shortcut;
  $('#version').textContent = 'Wattle ' + s.version;
  for (const b of all('[data-theme]'))
    b.setAttribute('aria-pressed', String(b.dataset.theme === s.prefs.theme));
  for (const b of all('[data-zoom]')) {
    if (b.dataset.zoom === '0') b.textContent = s.prefs.zoom + '%';
    b.disabled = (s.prefs.zoom <= 75 && +b.dataset.zoom < 0) || (s.prefs.zoom >= 150 && +b.dataset.zoom > 0);
  }
  for (const b of all('[data-pref]')) {
    b.checked = b.dataset.pref === 'auto' ? s.auto : s.prefs[b.dataset.pref];
    b.disabled = (!s.tray && b.dataset.pref.endsWith('ToTray')) || (b.dataset.pref === 'startMinimised' && !s.auto);
  }
  $('#empty').hidden = !!s.files.length;
  $('#results').hidden = !s.files.length;
  $('#queueTitle').textContent = 'Files (' + s.files.length + ')';
  // Preserve drag targets and focus when another item reports progress.
  const container = $('#files');
  const ids = new Set(s.files.map((f) => f.id));
  for (const row of [...container.children]) if (!ids.has(row.id)) row.remove();
  for (const f of s.files) {
    const old = document.getElementById(f.id);
    const key = f.status + f.progress;
    if (old?.dataset.key === key) continue;
    const card = fileCard(f);
    card.id = f.id;
    card.dataset.key = key;
    if (old) old.replaceWith(card);
    else container.append(card);
  }
}
window.wattle.listen(paint);
act('ready');
