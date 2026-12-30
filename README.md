# Lex Outliner for Mac and Windows

[Lex Outliner](https://lex.nicholasgirard.com) in its own window, on a Mac or a Windows PC. On a Mac with a Touch Bar it has buttons: **Class Mode** | **Case**, **Case brief**,
**Authority**, **Problem**, **Summary**, **Rule**, **Test** | **Outline** and **Outline beside notes**, each with Lex's
icon in your node type's color. It can also keep a backup of all your notes in a folder you choose (Settings → Backups,
or File → Choose Backup Folder…): the newest copy, plus one a day for 30 days.

The window shows the website, so every change to Lex reaches the app on its own. Only the app itself (the window, the
Touch Bar, the menus) is updated from here, and it updates itself: when a new version is out it offers **Update and
Restart**.

The menu bar reaches most of the app: **Format** (bold, headings, moving bullets), **Bullet** (Case, Rule, Test… and
class notes) and **View** (Notes, Outline, Attack Sheet, Notebook, the sidebar), with Settings, Find and Print under
their usual shortcuts. It shows the shortcuts you've set in Lex.

## Installing on a Mac

1. Open the newest [release](https://github.com/thelawboy/lex-outliner-releases/releases/latest) and download
   **Lex-Outliner-mac.dmg**.
2. Open it and drag **Lex Outliner** into **Applications**.
3. The first time, macOS refuses to open it, because it isn't signed with a paid Apple developer account. Click
   **Done**, then open **System Settings → Privacy & Security**, scroll down and click **Open Anyway** next to
   Lex Outliner. You only do this once: updates the app installs itself don't ask again.

If macOS says the app "is damaged", run `xattr -cr "/Applications/Lex Outliner.app"` in Terminal and open it again.

## Installing on Windows

1. Open the newest [release](https://github.com/thelawboy/lex-outliner-releases/releases/latest) and download
   **Lex-Outliner-windows-setup.exe** (64-bit Windows 10 or 11).
2. Open it. Windows may show **Windows protected your PC**, because the app isn't signed with a paid certificate:
   click **More info**, then **Run anyway**. Your browser may also ask whether to keep the download: choose **Keep**.
3. It installs for your account only (no administrator needed), adds Lex Outliner to the Start menu and the desktop,
   and opens it. Updates the app installs itself don't ask again. Uninstall it from Settings → Apps.

The menu bar (File, Edit, Format, Bullet, View, Help) is hidden; press **Alt** to show it. Remember me keeps your password encrypted
with your Windows account.

## What's here, and what isn't

This repository holds only the desktop app: a window onto lex.nicholasgirard.com, its Touch Bar, and its updater. No
notes, accounts, keys or passwords are here or in the app; your notes are stored by the website, behind your sign-in.

- `main.js`: the window and the Touch Bar. Links to other sites open in your browser; Overleaf opens inside.
- `preload.js`: all the website gets from the app: Touch Bar commands, and a way to say how the buttons look.
- `backup.js`: folder backups. The website builds the backup; this writes it into your folder as `Latest/` and
  `Daily/<date>/`, keeping 30 days, and accepts only the backup's own file names (tested in `test/backup.test.cjs`).
- `update.js` (with its pure parts in `updatelib.js`, tested in `test/update.test.cjs`): updates. It reads
  `latest.json` from the newest release here, downloads that release's file for this computer only from this repository
  over HTTPS and checks it against its SHA-256. On the Mac it checks the app's signature, swaps it in and restarts; on
  Windows it runs the installer silently as Lex quits, and the installer opens Lex again.
- `.github/workflows/release.yml`: builds the app on GitHub's Macs and Windows machines and publishes the release, for a new `version` in
  `package.json` (with `NOTES.txt` as its notes).
