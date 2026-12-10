// The updater's pure parts (updatelib.js): reading latest.json, which file a platform downloads, how the Windows
// installer is run, and whether this copy can update itself. Also: every file the app requires is packaged.
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const { parseLatest, assetUrl, installerArgs, installedOnWindows } = require('../updatelib.js');

const SUM = 'a'.repeat(64), WSUM = 'b'.repeat(64);
// A Mac-only latest.json (1.2.4 and before) still reads, with no Windows build.
assert.deepEqual(parseLatest({ version: '1.2.4', sha256: SUM, notes: 'x' }), { version: '1.2.4', sha256: SUM, notes: 'x', win: null });
// With a Windows build.
assert.deepEqual(parseLatest({ version: '1.3.0', sha256: SUM, notes: '', win: { sha256: WSUM } }).win, { sha256: WSUM });
// A malformed Windows entry is ignored, not trusted.
assert.equal(parseLatest({ version: '1.3.0', sha256: SUM, win: { sha256: 'nope' } }).win, null);
assert.throws(() => parseLatest({ version: '1.3', sha256: SUM }));
assert.throws(() => parseLatest({ version: '1.3.0', sha256: 'short' }));
// Downloads come only from this repository's release of that version.
assert.equal(assetUrl('1.3.0', 'darwin'), 'https://github.com/thelawboy/lex-outliner-releases/releases/download/v1.3.0/Lex-Outliner-mac.zip');
assert.equal(assetUrl('1.3.0', 'win32'), 'https://github.com/thelawboy/lex-outliner-releases/releases/download/v1.3.0/Lex-Outliner-windows-setup.exe');
// The installer runs silently over the installed copy and opens Lex again afterwards.
assert.deepEqual(installerArgs(), ['/S', '--updated', '--force-run']);
// Installed by the installer (its uninstaller beside it): can update itself; a copy run from elsewhere can't.
const dir = 'C:\\Users\\me\\AppData\\Local\\Programs\\lex-outliner-desktop';
assert.equal(installedOnWindows(dir + '\\Lex Outliner.exe', p => p === dir + '\\Uninstall Lex Outliner.exe'), dir);
assert.equal(installedOnWindows('D:\\Downloads\\win-unpacked\\Lex Outliner.exe', () => false), null);
// Every local file main.js requires (and those they require) is in the packaged app's file list.
const pkg = require('../package.json'); const ship = new Set(pkg.build.files);
const seen = new Set(); const walk = f => { if (seen.has(f)) return; seen.add(f); assert.ok(ship.has(f), `${f} is required but not packaged`); for (const m of fs.readFileSync(path.join(__dirname, '..', f), 'utf8').matchAll(/require\('\.\/([\w.-]+?)(?:\.js)?'\)/g)) walk(m[1] + '.js'); };
walk('main.js'); walk('preload.js');
console.log('update.js: all passed');
