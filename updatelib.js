// The updater's pure parts, kept apart from Electron so they can be tested with plain Node (test/update.test.cjs).
const path = require('path');

const REPO = 'thelawboy/lex-outliner-releases';
const LATEST = `https://github.com/${REPO}/releases/latest/download/latest.json`;
const page = v => `https://github.com/${REPO}/releases/tag/v${v}`;
/** What each platform downloads to update: the Mac app as a zip, the Windows installer. */
const FILE = { darwin: 'Lex-Outliner-mac.zip', win32: 'Lex-Outliner-windows-setup.exe' };
const assetUrl = (v, platform) => `https://github.com/${REPO}/releases/download/v${v}/${FILE[platform]}`;

const SHA = /^[0-9a-f]{64}$/;
/**
 * latest.json: {version, sha256 (the Mac zip), notes, win?: {sha256} (the Windows installer)}. Releases before 1.3.0
 * have no win; older Mac copies read only version and sha256, so those stay at the top.
 */
function parseLatest(j) {
  if (!j || typeof j.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(j.version) || typeof j.sha256 !== 'string' || !SHA.test(j.sha256)) throw new Error('latest.json is malformed');
  const win = j.win && typeof j.win.sha256 === 'string' && SHA.test(j.win.sha256) ? { sha256: j.win.sha256 } : null;
  return { version: j.version, sha256: j.sha256, notes: typeof j.notes === 'string' ? j.notes.slice(0, 600) : '', win };
}

/** How the Windows installer is run to update: silently, over this copy, then it opens Lex again. */
const installerArgs = () => ['/S', '--updated', '--force-run'];

/**
 * The folder Lex is installed in on Windows, if it was installed by its installer (its uninstaller sits beside it), so
 * the installer can update it; null for a copy run from anywhere else. exists: (file) => boolean.
 */
function installedOnWindows(execPath, exists) {
  const dir = path.win32.dirname(execPath);
  return exists(path.win32.join(dir, 'Uninstall Lex Outliner.exe')) ? dir : null;
}

module.exports = { REPO, LATEST, page, assetUrl, parseLatest, installerArgs, installedOnWindows };
