# Lex Outliner for Mac and Windows (public)

The Electron shell for Lex Outliner (the web app lives in the private repository thelawboy/Lex-Outliner, deployed at
lex.nicholasgirard.com; its page side of the Touch Bar is src/app/desktop.ts there, checked by scripts/checks/desktop.cjs).
This repository is **public** on purpose: installed copies download updates from its releases without a GitHub login.
Never put secrets, notes or the web app's code here.

- `main.js` window + Touch Bar + right-click menu (`context-menu`: spelling suggestions and Learn Spelling from macOS's
  spellchecker, Look Up, Cut/Copy/Paste; Electron has none by default; the page's own menus prevent it) (page-described buttons through `lex:bar`; items with a `group` (preload `caps: ['segments']`, 1.2.3 on) become one
  full button for 'mode' and segmented-control strips for 'types'/'views', so all fit beside the Control Strip; validated: known commands, #rrggbb, small PNG
  data URLs, only from the site's own frame). `preload.js` exposes `onCommand`, `setBar`, `caps`, `backup` and `creds`.
- `menu.js` (pure, test/menu.test.cjs; 1.4.0 on) the menu bar: File, Edit, Format, Bullet, View, Window, Help. Items send
  commands to the page (src/app/appmenu.ts there; add a command in both). The page sends your shortcuts and what's on
  (`setMenu`, preload caps 'menu'; `cleanMenu` keeps only known commands and real shortcuts) and the menu is rebuilt when
  they change. The page gets keys first, so an item's shortcut runs only if the page didn't use it. With an Overleaf
  window in front, shortcuts are left to it. View has two sizes (1.4.1 on): the notes' text (`text-bigger`…, the
  page's own zoom) and the whole window (Electron's zoom roles).
- `backup.js` folder backups: the page sends files ({name, text}: hornbook-backup.json, markdown/*.md); `clean` refuses
  anything else; written to <folder>/Latest (swapped in whole) and Daily/<date> (30 kept). Settings in userData/backup.json;
  IPC `lex:backup-*` (only from the site's frame); File menu items; offered once on first launch. `npm test` runs
  test/backup.test.cjs (also in the release workflow).
- `creds.js` Remember me (1.2.4 on): the sign-in screen's email and password, saved when you sign in with Remember me
  ticked, in userData/signin.json encrypted with safeStorage (a key in the Keychain; nothing kept if that's unavailable),
  mode 600; IPC `lex:creds-get/save/clear` only from the site's frame; preload `creds` and caps 'creds'; File menu →
  Forget Saved Password. Ad hoc signing means macOS may ask once after an update to let the app use its Keychain item.
  `npm test` runs test/creds.test.cjs too.
- `links.js` (pure, test/links.test.cjs) which window a link or a menu command goes to: `guard` in main.js puts it on the
  app's window and on Overleaf windows opened from it (any https page there, since signing in passes through Google or a
  school); menu commands go to the app's own window (`homes`), never an Overleaf one.
- `update.js` self-updater (no Apple account, so no Squirrel/electron-updater): `latest.json` from the newest release,
  zip from `releases/download/v<version>/` of this repo only (requests retried on 5xx/429/network errors, `get`; automatic
  checks that fail stay quiet and retry in 30 min; errors in plain words, `Trouble`), SHA-256 checked, `codesign --verify`, then a detached
  script swaps the bundle after the app quits and reopens it. Falls back to the release page when the app can't write
  to its own location (disk image, App Translocation).
- Windows (1.3.0 on): the same app, built on GitHub's Windows machines as an unsigned per-user NSIS installer,
  `Lex-Outliner-windows-setup.exe` (x64; `npm run dist:win`). `main.js` branches on `MAC`: no Touch Bar, the same
  menus hidden until Alt (`autoHideMenuBar`), Windows words (`W`: this PC, File Explorer, OneDrive); one copy
  at a time (`requestSingleInstanceLock`, both platforms). The updater's pure parts are `updatelib.js` (latest.json's
  `win: {sha256}`, the file per platform, `installerArgs` `/S --updated --force-run`, `installedOnWindows`: the
  uninstaller beside the exe), tested in test/update.test.cjs, which also checks every required file is in `build.files`.
  preload exposes `platform`, which the page uses for its words (Mac or PC, Finder or File Explorer, Keychain).
  release.yml: `mac` and `windows` jobs build and upload artifacts; `publish` (main only) writes latest.json and makes
  the release; run by hand on a branch it only builds.
- Versions are plain X.X.X (the owner's choice). For a release: bump `version` in package.json (and package-lock.json:
  `npm install --package-lock-only`), write `NOTES.txt`, push to main; `.github/workflows/release.yml` builds and
  publishes `v<version>` with the .dmg, .zip and latest.json. Also update `public/desktop.json` in the private repo
  (version, release url): copies older than 1.2.0 read that instead.
- Owner is a law student; explain plainly. Ad hoc signed, unsigned by Apple: first install needs Open Anyway.
