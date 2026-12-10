// Updates for Lex Outliner on the Mac and Windows, without paid signing.
//
// Each release here (github.com/thelawboy/lex-outliner-releases) carries the Mac app as a .zip, the Windows installer
// and a latest.json: {version, sha256, notes, win: {sha256}} (updatelib.js reads it). The app reads latest.json from
// the newest release, and when it names a newer version it offers Update and Restart: it downloads that release's file
// for this computer (only from this repository, over HTTPS) and checks it against its sha256. On the Mac it unpacks the
// zip, checks the app's signature is intact, then quits, swaps the new app in place of this one and opens it; a file the
// app downloads itself isn't marked as downloaded from the internet, so macOS doesn't ask again. On Windows it runs the
// installer silently over this copy as Lex quits, and the installer opens Lex again. If this copy can't replace itself
// (on the Mac run from the disk image or not yet in Applications; on Windows not installed by the installer), it offers
// the release page instead.
const { app, dialog, shell, net } = require('electron');
const { execFile, spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { LATEST, page, assetUrl, parseLatest, installerArgs, installedOnWindows } = require('./updatelib');

const WIN = process.platform === 'win32';
const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
const seenFile = () => path.join(app.getPath('userData'), 'update-seen.txt');
const run = (cmd, args) => new Promise((res, rej) => execFile(cmd, args, (err, out) => (err ? rej(err) : res(String(out)))));

/**
 * Where this copy can replace itself, or null. Mac: its bundle, in a folder it may write to, not the disk image or a
 * translocated copy. Windows: its install folder, when the installer put it there.
 */
function selfPath() {
  if (WIN) return installedOnWindows(process.execPath, f => fs.existsSync(f));
  const p = path.resolve(path.dirname(process.execPath), '..', '..');
  if (!p.endsWith('.app') || p.startsWith('/Volumes/') || p.includes('/AppTranslocation/')) return null;
  try { fs.accessSync(path.dirname(p), fs.constants.W_OK); fs.accessSync(p, fs.constants.W_OK); return p; } catch { return null; }
}

/** Plain words for a failed request. */
class Trouble extends Error {}
const say = status => (status >= 500 || status === 429 ? `GitHub is having trouble right now (error ${status}). Try again in a few minutes.` : status === 404 ? 'The update wasn’t found on GitHub.' : `GitHub answered with error ${status}.`);
/** A request, tried up to three times when GitHub is busy or the connection drops (2 s, then 6 s apart). */
async function get(url, opts = {}) {
  let last;
  for (const wait of [0, 2000, 6000]) {
    if (wait) await new Promise(res => setTimeout(res, wait));
    try {
      const r = await net.fetch(url, opts);
      if (r.ok) return r;
      last = new Trouble(say(r.status));
      if (!(r.status >= 500 || r.status === 429)) break;
    } catch { last = new Trouble('Lex couldn’t reach GitHub. Check your connection and try again.'); }
  }
  throw last;
}

async function latest() {
  const r = await get(LATEST, { cache: 'no-store' });
  return parseLatest(await r.json());
}

/** Download the release's file for this computer, showing progress on the Dock or taskbar icon, and return its sha256. */
async function download(win, version, file) {
  const r = await get(assetUrl(version, process.platform));
  if (!r.body) throw new Trouble('The download was empty. Try again in a few minutes.');
  const total = +r.headers.get('content-length') || 0;
  const hash = crypto.createHash('sha256'); const out = fs.createWriteStream(file);
  const reader = r.body.getReader(); let got = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      hash.update(value); got += value.length;
      if (!out.write(Buffer.from(value))) await new Promise(res => out.once('drain', res));
      if (total && !win.isDestroyed()) win.setProgressBar(got / total);
    }
  } finally { await new Promise(res => out.end(res)); if (!win.isDestroyed()) win.setProgressBar(-1); }
  return hash.digest('hex');
}

/** Download, check, unpack and swap in the new version, then restart. Throws with a plain message if anything fails. */
async function install(win, info, target) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lex-update-'));
  if (WIN) {
    // The installer, checked against its fingerprint, runs once Lex has quit: it replaces this copy and opens Lex again.
    const exe = path.join(dir, 'Lex-Outliner-windows-setup.exe');
    const sum = await download(win, info.version, exe);
    if (sum !== info.win.sha256) throw new Error('The download didn’t match its fingerprint, so it wasn’t installed.');
    spawn(exe, installerArgs(), { detached: true, stdio: 'ignore' }).unref();
    app.quit();
    return;
  }
  const zip = path.join(dir, 'update.zip');
  const sum = await download(win, info.version, zip);
  if (sum !== info.sha256) throw new Error('The download didn’t match its fingerprint, so it wasn’t installed.');
  const unpacked = path.join(dir, 'app'); fs.mkdirSync(unpacked);
  await run('/usr/bin/ditto', ['-x', '-k', zip, unpacked]);
  const name = fs.readdirSync(unpacked).find(f => f.endsWith('.app'));
  if (!name) throw new Error('The download didn’t contain the app.');
  const fresh = path.join(unpacked, name);
  await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', fresh]);
  // A small script waits for this app to quit, swaps the new one in (putting the old one back if that fails), and opens it.
  const script = path.join(dir, 'swap.sh');
  fs.writeFileSync(script, [
    '#!/bin/bash',
    'pid="$1"; old="$2"; new="$3"; back="$old.previous"',
    'for i in $(seq 1 150); do kill -0 "$pid" 2>/dev/null || break; sleep 0.2; done',
    'rm -rf "$back"',
    'if mv "$old" "$back" && mv "$new" "$old"; then rm -rf "$back"; else [ -d "$back" ] && [ ! -d "$old" ] && mv "$back" "$old"; fi',
    'xattr -dr com.apple.quarantine "$old" 2>/dev/null',
    'open "$old"',
    'rm -rf "$(dirname "$0")"',
  ].join('\n'), { mode: 0o700 });
  spawn('/bin/bash', [script, String(process.pid), target, fresh], { detached: true, stdio: 'ignore' }).unref();
  app.quit();
}

/**
 * Look for a newer version. On its own (asked = false) it says so once per version; from the menu it always answers.
 */
async function checkUpdates(win, asked) {
  let info;
  try { info = await latest(); } catch (e) {
    // On its own, a failed check stays quiet and tries again in half an hour; asked from the menu, it says why.
    if (asked) dialog.showMessageBox(win, { message: 'Couldn’t check for updates', detail: e instanceof Trouble ? e.message : 'Lex couldn’t read the update information. Try again in a few minutes.' });
    else setTimeout(() => { if (!win.isDestroyed()) checkUpdates(win, false); }, 30 * 60 * 1000);
    return;
  }
  if (!newer(info.version, app.getVersion())) {
    if (asked) dialog.showMessageBox(win, { message: 'Lex Outliner is up to date', detail: `You have version ${app.getVersion()}. Changes to Lex itself reach this app on their own; only the app’s window${WIN ? ' and menus' : ' and Touch Bar'} need an update.` });
    return;
  }
  let seen = ''; try { seen = fs.readFileSync(seenFile(), 'utf8').trim(); } catch { /* first time */ }
  if (!asked && seen === info.version) return;
  try { fs.writeFileSync(seenFile(), info.version); } catch { /* ignore */ }
  // A release without a Windows build (before 1.3.0) has nothing to install here.
  if (WIN && !info.win) return;
  const target = selfPath();
  const detail = `You have ${app.getVersion()}.${info.notes ? ' ' + info.notes : ''}`;
  if (!target) {
    const { response } = await dialog.showMessageBox(win, { message: `Lex Outliner ${info.version} is available`, detail: `${detail}\n\n${WIN ? 'This copy can’t update itself (it wasn’t installed with the Lex Outliner installer).' : 'This copy can’t update itself (open Lex Outliner from your Applications folder to allow it).'} Download it instead?`, buttons: ['Download', 'Later'], defaultId: 0, cancelId: 1 });
    if (response === 0) shell.openExternal(page(info.version));
    return;
  }
  const { response } = await dialog.showMessageBox(win, { message: `Lex Outliner ${info.version} is available`, detail: `${detail}\n\nIt downloads in the background (the ${WIN ? 'taskbar' : 'Dock'} icon shows progress), then Lex restarts. Your notes aren’t affected.`, buttons: ['Update and Restart', 'Later'], defaultId: 0, cancelId: 1 });
  if (response !== 0) return;
  try { await install(win, info, target); } catch (e) {
    const { response: r2 } = await dialog.showMessageBox(win, { type: 'warning', message: 'The update couldn’t be installed', detail: `${e && e.message ? e.message : e}\n\nYou can download it and install it by hand instead.`, buttons: ['Download', 'Close'], defaultId: 0, cancelId: 1 });
    if (r2 === 0) shell.openExternal(page(info.version));
  }
}

module.exports = { checkUpdates };
