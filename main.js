// Lex Outliner for the Mac and Windows: a window that opens the web app (so every update to lex.nicholasgirard.com shows
// up here with no new download), plus (on the Mac) Touch Bar buttons for the node types, folder backups of your notes (backup.js), and
// updates of this app itself (update.js), and Remember me's saved sign-in (creds.js). The buttons send a command to the page through
// preload.js; the page runs it like its own toolbar button (src/app/desktop.ts). Nothing here touches your data.
const { app, BrowserWindow, TouchBar, shell, Menu, ipcMain, nativeImage, dialog, clipboard, safeStorage } = require('electron');
const { checkUpdates } = require('./update');
const { writeBackup } = require('./backup');
const { makeCreds } = require('./creds');
const { HOME, HOST, newWindow, follow, appWindow } = require('./links');
const fs = require('fs');
const path = require('path');

const MAC = process.platform === 'darwin';
/** The words for this computer: the Mac's or Windows'. */
const W = MAC
  ? { here: 'this Mac', files: 'Finder', cloud: 'iCloud Drive or Google Drive' }
  : { here: 'this PC', files: 'File Explorer', cloud: 'OneDrive or Google Drive' };
/** The app's own windows, not the Overleaf ones opened from them. */
const homes = [];

/** The Touch Bar until the page says how it should look: [label, command, color]. */
const BUTTONS = [
  ['Class Mode', 'classnote', '#C2410C'],
  ['Case', 'case', '#9E1B32'], ['Brief', 'brief', '#9E1B32'], ['Authority', 'authority', '#6A3FA0'], ['Problem', 'problem', '#3D7A2E'],
  ['Summary', 'summary', '#8A6A00'], ['Rule', 'rule', '#1F4FA8'], ['Test', 'test', '#4F4FB8'],
  ['Outline', 'outline', ''], ['Beside notes', 'dual', ''],
];
const GAP_BEFORE = new Set(['case', 'outline']);

const stateFile = () => path.join(app.getPath('userData'), 'window.json');
function savedBounds() { try { return JSON.parse(fs.readFileSync(stateFile(), 'utf8')); } catch { return {}; } }
function saveBounds(win) { try { fs.writeFileSync(stateFile(), JSON.stringify(win.getBounds())); } catch { /* not worth stopping for */ } }

/**
 * Build the Touch Bar from items {cmd, label, icon?, color?, on?, gap?}. The page sends these (src/app/desktop.ts):
 * the app's own icons as white PNGs at 2x, on each type's color from your Node types; Outline and Beside notes are
 * lit (blue) while showing. Only known commands, #rrggbb colors and small PNG data URLs are taken.
 */
/** An item's icon as an image, if it sent a small PNG. */
function iconOf(it) {
  if (typeof it.icon !== 'string' || !it.icon.startsWith('data:image/png;base64,') || it.icon.length >= 200000) return null;
  const img = nativeImage.createFromBuffer(Buffer.from(it.icon.slice(22), 'base64'), { scaleFactor: 2 });
  return img.isEmpty() ? null : img;
}
/**
 * Build the Touch Bar. Items the page marks with a group (1.2.3 on) are laid out compactly so all of them fit beside
 * the Control Strip: 'mode' items as full buttons (Class Mode, colored while on), 'types' and 'views' as strips of
 * icons (a segmented control), each icon drawn by the page in its own color. Items without a group (an older page, or
 * before the page speaks) are full buttons with colored backgrounds, as before.
 */
function touchBar(win, items) {
  const { TouchBarButton, TouchBarSpacer, TouchBarSegmentedControl } = TouchBar;
  const send = cmd => () => { if (!win.isDestroyed()) win.webContents.send('lex:cmd', cmd); };
  const button = it => {
    const opts = { accessibilityLabel: it.label, click: send(it.cmd) };
    const icon = iconOf(it);
    if (icon) opts.icon = icon; else opts.label = it.label;
    const color = it.on ? '#0A84FF' : it.color;
    if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) opts.backgroundColor = color;
    return new TouchBarButton(opts);
  };
  const out = [];
  for (let i = 0; i < items.length;) {
    const it = items[i];
    if (it.group === 'types' || it.group === 'views') {
      const run = []; while (i < items.length && items[i].group === it.group) run.push(items[i++]);
      if (out.length) out.push(new TouchBarSpacer({ size: 'small' }));
      out.push(new TouchBarSegmentedControl({
        segmentStyle: 'separated', mode: 'buttons',
        segments: run.map(r => { const icon = iconOf(r); return icon ? { icon } : { label: r.label }; }),
        change: idx => { if (run[idx]) send(run[idx].cmd)(); },
      }));
      continue;
    }
    if (it.gap && out.length) out.push(new TouchBarSpacer({ size: 'small' }));
    out.push(button(it)); i++;
  }
  return new TouchBar({ items: out });
}
// Before the page speaks: the same compact layout, with labels in place of icons.
const defaultItems = () => BUTTONS.map(([label, cmd, color]) => ({ cmd, label, color: cmd === 'classnote' ? '' : color, gap: GAP_BEFORE.has(cmd), group: cmd === 'classnote' ? 'mode' : cmd === 'outline' || cmd === 'dual' ? 'views' : 'types' }));
const KNOWN = new Set(BUTTONS.map(b => b[1]));

/* Folder backups (backup.js writes them). Settings live in backup.json in the app's own data folder: the folder you
   chose, when the last backup was written, and the last error. The page asks for these through preload.js. */
const bkFile = () => path.join(app.getPath('userData'), 'backup.json');
function bkRead() { try { const j = JSON.parse(fs.readFileSync(bkFile(), 'utf8')); return { folder: typeof j.folder === 'string' ? j.folder : null, last: j.last || null, error: j.error || null, asked: !!j.asked }; } catch { return { folder: null, last: null, error: null, asked: false }; } }
function bkWrite(st) { try { fs.writeFileSync(bkFile(), JSON.stringify(st)); } catch { /* not worth stopping for */ } }
const bkStatus = () => { const { folder, last, error } = bkRead(); return { folder, last, error }; };
async function bkChoose(win) {
  const r = await dialog.showOpenDialog(win, { title: 'Choose a folder for Lex Outliner backups', buttonLabel: 'Back Up Here', properties: ['openDirectory', 'createDirectory'], message: `Lex keeps its newest backup here, plus one a day for 30 days. A folder in ${W.cloud} is copied online too.` });
  if (!r.canceled && r.filePaths[0]) bkWrite({ ...bkRead(), folder: r.filePaths[0], error: null, asked: true });
  return bkStatus();
}
/** Only the page from Lex's own site, in our window, may use these. */
const fromSite = e => { try { return new URL(e.senderFrame.url).host === HOST; } catch { return false; } };
ipcMain.handle('lex:backup-status', e => (fromSite(e) ? bkStatus() : null));
// Remember me (creds.js): the sign-in screen reads, saves or forgets your email and password, encrypted with the
// Keychain on the Mac and with your Windows account on Windows (Electron's safeStorage).
const creds = makeCreds(() => path.join(app.getPath('userData'), 'signin.json'), safeStorage);
ipcMain.handle('lex:creds-get', e => (fromSite(e) ? creds.read() : null));
ipcMain.handle('lex:creds-save', (e, c) => { if (!fromSite(e)) return false; try { return creds.save(c); } catch { return false; } });
ipcMain.handle('lex:creds-clear', e => { if (fromSite(e)) creds.clear(); });
ipcMain.handle('lex:backup-choose', e => (fromSite(e) ? bkChoose(BrowserWindow.fromWebContents(e.sender)) : null));
ipcMain.handle('lex:backup-show', e => { if (fromSite(e)) { const f = bkRead().folder; if (f) shell.openPath(f); } });
ipcMain.handle('lex:backup-save', async (e, files) => {
  if (!fromSite(e)) return null;
  const st = bkRead(); if (!st.folder) return bkStatus();
  try { const last = await writeBackup(st.folder, files); bkWrite({ ...st, last, error: null }); }
  catch (err) { bkWrite({ ...st, error: String(err && err.message ? err.message : err).slice(0, 200) }); }
  return bkStatus();
});
/** Once, on the first launch with backups: offer to choose a folder. */
async function offerBackups(win) {
  const st = bkRead(); if (st.folder || st.asked) return;
  bkWrite({ ...st, asked: true });
  const { response } = await dialog.showMessageBox(win, { message: 'Back up your notes to a folder?', detail: `Lex can keep a copy of all your notes in a folder on ${W.here}, updated a couple of minutes after you edit, with one copy a day for 30 days. Choose a folder in ${W.cloud} and it’s copied online too. You can change this later in Settings → Backups.`, buttons: ['Choose Folder…', 'Not Now'], defaultId: 0, cancelId: 1 });
  if (response === 0) { await bkChoose(win); if (bkRead().folder && !win.isDestroyed()) win.webContents.send('lex:cmd', 'backup-now'); }
}

/** Where links go, for the app's window (home) and for Overleaf windows opened from it, and any they open (links.js). */
function guard(win, home) {
  // New windows: Overleaf inside the app, everything else (Cornell LII, eCFR, the ABA…) in your browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    const to = newWindow(url); if (to === 'browser') shell.openExternal(url);
    return { action: to === 'inside' ? 'allow' : 'deny' };
  });
  win.webContents.on('did-create-window', child => guard(child, false));
  // Leaving the app's own site in its window goes to your browser instead.
  win.webContents.on('will-navigate', (e, url) => {
    const to = follow(url, home); if (to === 'stay') return;
    e.preventDefault(); if (to === 'browser') shell.openExternal(url);
  });
}

function open() {
  const b = savedBounds();
  const win = new BrowserWindow({
    width: b.width || 1400, height: b.height || 900, x: b.x, y: b.y, minWidth: 480, minHeight: 360,
    title: 'Lex Outliner', backgroundColor: '#ffffff', show: false, autoHideMenuBar: !MAC,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true },
  });
  if (MAC) win.setTouchBar(touchBar(win, defaultItems()));
  // The page describes the buttons (icons, your types' colors); only this window's own site may.
  const onBar = (e, items) => {
    if (!MAC || e.sender !== win.webContents || !Array.isArray(items) || items.length > 16) return;
    let host = ''; try { host = new URL(e.senderFrame.url).host; } catch { /* ignore */ }
    if (host !== HOST) return;
    const clean = items.filter(it => it && KNOWN.has(it.cmd)).map(it => ({ cmd: it.cmd, label: String(it.label || it.cmd).slice(0, 40), icon: it.icon, color: it.color, on: !!it.on, gap: !!it.gap, group: ['mode', 'types', 'views'].includes(it.group) ? it.group : undefined }));
    if (clean.length) win.setTouchBar(touchBar(win, clean));
  };
  ipcMain.on('lex:bar', onBar);
  win.on('closed', () => ipcMain.removeListener('lex:bar', onBar));
  homes.push(win); win.on('closed', () => homes.splice(homes.indexOf(win), 1));
  win.once('ready-to-show', () => win.show());
  win.on('close', () => saveBounds(win));
  guard(win, true);
  // Right-click: Electron has no menu of its own, so build the usual one: spelling suggestions for a misspelled word,
  // Learn Spelling, Look Up, then Cut / Copy / Paste. The page's own menus (a bullet's dot, a table cell) take the click
  // themselves and this doesn't appear.
  win.webContents.on('context-menu', (_e, p) => {
    const items = [];
    if (p.misspelledWord) {
      for (const w of (p.dictionarySuggestions || []).slice(0, 6)) items.push({ label: w, click: () => win.webContents.replaceMisspelling(w) });
      if (!(p.dictionarySuggestions || []).length) items.push({ label: 'No Guesses Found', enabled: false });
      items.push({ label: 'Learn Spelling', click: () => win.webContents.session.addWordToSpellCheckerDictionary(p.misspelledWord) }, { type: 'separator' });
    }
    const sel = (p.selectionText || '').trim();
    if (sel && process.platform === 'darwin') items.push({ label: `Look Up “${sel.length > 24 ? sel.slice(0, 23) + '…' : sel}”`, click: () => win.webContents.showDefinitionForSelection() }, { type: 'separator' });
    if (p.linkURL && /^https?:/.test(p.linkURL)) items.push({ label: 'Open Link in Browser', click: () => shell.openExternal(p.linkURL) }, { label: 'Copy Link', click: () => clipboard.writeText(p.linkURL) }, { type: 'separator' });
    if (p.isEditable) {
      const f = p.editFlags || {};
      items.push({ role: 'cut', enabled: !!f.canCut }, { role: 'copy', enabled: !!f.canCopy }, { role: 'paste', enabled: !!f.canPaste }, { role: 'pasteAndMatchStyle', enabled: !!f.canPaste }, { type: 'separator' }, { role: 'selectAll' });
    } else if (sel) items.push({ role: 'copy' });
    while (items.length && items[items.length - 1].type === 'separator') items.pop();
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win });
  });
  win.loadURL(HOME);
  return win;
}

/** The app's window to act on from the menu, even with an Overleaf window in front. */
const front = () => appWindow(BrowserWindow.getFocusedWindow(), homes);
function menu() {
  const backups = [
    { label: 'Back Up Now', accelerator: 'CmdOrCtrl+Shift+B', click: () => { const w = front(); if (w) w.webContents.send('lex:cmd', 'backup-now'); } },
    { label: 'Choose Backup Folder…', click: () => { const w = front(); if (w) bkChoose(w); } },
    { label: `Show Backups in ${W.files}`, click: () => { const f = bkRead().folder; if (f) shell.openPath(f); } },
    { type: 'separator' },
    { label: 'Forget Saved Password', click: () => { creds.clear(); dialog.showMessageBox({ message: 'Your saved password is forgotten.', detail: 'Next time you sign in, it won’t be filled in for you. Tick Remember me to save it again.' }); } },
  ];
  const updates = { label: 'Check for Updates…', click: () => { const w = front(); if (w) checkUpdates(w, true); } };
  const view = { label: 'View', submenu: [{ role: 'reload' }, { role: 'forceReload' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }, { type: 'separator' }, { role: 'toggleDevTools' }] };
  if (MAC) return [
    { label: app.name, submenu: [{ role: 'about' }, updates, { type: 'separator' }, { role: 'services' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] },
    { label: 'File', submenu: [...backups, { type: 'separator' }, { role: 'close' }] }, { role: 'editMenu' }, view, { role: 'windowMenu' },
  ];
  // Windows: the usual File / Edit / View / Help, hidden until you press Alt (autoHideMenuBar).
  return [
    { label: '&File', submenu: [...backups, { type: 'separator' }, { role: 'quit', label: 'E&xit' }] }, { role: 'editMenu' }, view,
    { label: '&Help', submenu: [updates, { type: 'separator' }, { label: 'About Lex Outliner', click: () => dialog.showMessageBox({ message: `Lex Outliner ${app.getVersion()}`, detail: 'The Lex Outliner website in its own window. Your notes are stored by the website, behind your sign-in.' }) }] },
  ];
}

// One copy at a time: opening Lex again brings up the window that's open.
if (!app.requestSingleInstanceLock()) app.quit();
else app.on('second-instance', () => { const w = homes[0] || BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
if (!MAC) app.setAppUserModelId('com.nicholasgirard.lexoutliner');

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate(menu()));
  const win = open();
  setTimeout(() => checkUpdates(win, false), 15000);
  setTimeout(() => { if (!win.isDestroyed()) offerBackups(win); }, 8000);
  setInterval(() => { const w = BrowserWindow.getAllWindows()[0]; if (w) checkUpdates(w, false); }, 6 * 3600 * 1000);
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) open(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
