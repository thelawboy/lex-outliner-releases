// The menu bar (File, Edit, Format, Bullet, View…), kept apart from Electron so it can be tested with plain Node
// (test/menu.test.cjs). Most items send a command to the page (src/app/appmenu.ts in the web app), which does what its own
// button does. The page says which shortcuts you use and what's on (`cleanMenu` checks what it sends), so the menu shows
// your shortcuts, changed ones included, and ticks what's showing.

/** The page's commands with a shortcut you can change there; the page sends the keys ("Mod+Alt+R"). */
const KEYED = ['strike', 'smallcaps', 'highlight', 'leadin', 'comment', 'chapter', 'h1', 'h2', 'h3', 'h4', 'plain', 'up', 'down', 'case', 'brief', 'authority',
  'problem', 'rule', 'test', 'algorithm', 'summary', 'notype', 'class-note', 'emphasis', 'to-outline', 'zoom-in', 'zoom-out', 'text-bigger', 'text-smaller', 'text-normal', 'classnote', 'reading', 'focus', 'quick-note'];
/** The commands with a tick: the document showing, and what's switched on. */
const TICKED = ['doc-notes', 'doc-outline', 'doc-attack', 'dual', 'sidebar', 'contents', 'classnote', 'reading', 'focus'];

const KEY = /^([A-Z0-9]|F([1-9]|1[0-9]|2[0-4])|[[\]/\\.,;'\-=`]|Space|Enter|Backspace|Delete|Tab|Home|End|PageUp|PageDown|Arrow(Up|Down|Left|Right))$/;
/** The page's "Mod+Alt+Shift+ArrowUp" as the menu's "CmdOrCtrl+Alt+Shift+Up"; '' for anything else. */
function accelerator(keys) {
  if (typeof keys !== 'string' || keys.length > 40) return '';
  const parts = keys.split('+'), key = parts.pop();
  if (parts[0] !== 'Mod' || !KEY.test(key) || parts.slice(1).some((p, i, a) => !['Alt', 'Shift'].includes(p) || a.indexOf(p) !== i)) return '';
  return ['CmdOrCtrl', ...parts.slice(1), key.replace(/^Arrow/, '')].join('+');
}
/** What the page sent, with only known commands and shortcuts kept: {keys: {command: accelerator}, on: [commands]}. */
function cleanMenu(m) {
  const keys = {}, sent = m && typeof m.keys === 'object' && m.keys ? m.keys : {};
  for (const cmd of KEYED) { const a = Object.prototype.hasOwnProperty.call(sent, cmd) ? accelerator(sent[cmd]) : ''; if (a) keys[cmd] = a; }
  return { keys, on: TICKED.filter(cmd => m && Array.isArray(m.on) && m.on.includes(cmd)) };
}

/**
 * The menus. mac: which computer; name: the app's name; files: Finder or File Explorer; send(command, by a shortcut?) → the page;
 * act: what the app does itself (backup, choose, show, forget, updates, about); state: cleanMenu's.
 */
function template({ mac, name, files, send, act, state }) {
  const line = { type: 'separator' };
  const item = (label, cmd, accelerator = state.keys[cmd]) => ({
    // A tick is the page's to change: put it back until the page says (Electron flips it on a click).
    label, id: cmd, click: (it, _win, e) => { if (it && it.type === 'checkbox') it.checked = state.on.includes(cmd); send(cmd, !!(e && e.triggeredByAccelerator)); },
    ...(accelerator ? { accelerator } : {}),
    ...(TICKED.includes(cmd) ? { type: 'checkbox', checked: state.on.includes(cmd) } : {}),
  });
  const settings = item(mac ? 'Settings…' : 'Settings', 'settings', 'CmdOrCtrl+,');
  const updates = { label: 'Check for Updates…', click: act.updates };
  const file = { label: mac ? 'File' : '&File', submenu: [
    item('New Course…', 'new-course'), item('New Quick Note', 'quick-note'), line,
    item('Export…', 'export'), item('Print for Class…', 'print-class'), item('Print…', 'print', 'CmdOrCtrl+P'), line,
    { label: 'Back Up Now', accelerator: 'CmdOrCtrl+Shift+B', click: act.backup }, { label: 'Choose Backup Folder…', click: act.choose },
    { label: `Show Backups in ${files}`, click: act.show }, line,
    { label: 'Forget Saved Password', click: act.forget }, line,
    ...(mac ? [{ role: 'close' }] : [settings, line, { role: 'quit', label: 'E&xit' }]),
  ] };
  const edit = { label: mac ? 'Edit' : '&Edit', submenu: [
    // The page's own undo: the system's would undo typing behind the app's back.
    item('Undo', 'undo', 'CmdOrCtrl+Z'), item('Redo', 'redo', mac ? 'CmdOrCtrl+Shift+Z' : 'CmdOrCtrl+Y'), line,
    { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'pasteAndMatchStyle' }, { role: 'delete' }, { role: 'selectAll' }, line,
    item('Find…', 'find', 'CmdOrCtrl+F'), item('Find a Command…', 'commands'),
    ...(mac ? [line, { label: 'Speech', submenu: [{ role: 'startSpeaking' }, { role: 'stopSpeaking' }] }] : []),
  ] };
  const format = { label: mac ? 'Format' : 'F&ormat', submenu: [
    item('Bold', 'bold', 'CmdOrCtrl+B'), item('Italic', 'italic', 'CmdOrCtrl+I'), item('Underline', 'underline', 'CmdOrCtrl+U'),
    item('Strikethrough', 'strike'), item('Small Caps', 'smallcaps'), item('Highlight', 'highlight'), item('Lead-In', 'leadin'), line,
    item('Chapter', 'chapter'), item('Heading 1', 'h1'), item('Heading 2', 'h2'), item('Heading 3', 'h3'), item('Heading 4', 'h4'), item('Normal Bullet', 'plain'), line,
    item('Indent', 'indent'), item('Outdent', 'outdent'), item('Move Up', 'up'), item('Move Down', 'down'),
  ] };
  const bullet = { label: mac ? 'Bullet' : '&Bullet', submenu: [
    item('Case', 'case'), item('Case Brief', 'brief'), item('Authority', 'authority'), item('Problem', 'problem'), line,
    item('Rule', 'rule'), item('Test', 'test'), item('Algorithm', 'algorithm'), item('Summary', 'summary'), line,
    item('No Type', 'notype'), line,
    item('Class Note', 'class-note'), item('Professor Emphasis', 'emphasis'), item('Comment Out', 'comment'), line,
    item('Copy to the Outline', 'to-outline'), line, item('Zoom In', 'zoom-in'), item('Zoom Out', 'zoom-out'),
  ] };
  const view = { label: mac ? 'View' : '&View', submenu: [
    item('Notes', 'doc-notes', 'CmdOrCtrl+1'), item('Outline', 'doc-outline', 'CmdOrCtrl+2'), item('Attack Sheet', 'doc-attack', 'CmdOrCtrl+3'), item('Outline Beside Notes', 'dual'), line,
    item('Notebook', 'notebook'), item('Statutes & Rules', 'library'), line,
    item('Sidebar', 'sidebar'), item('Contents', 'contents'), item('Class Mode', 'classnote'), item('Reading Mode', 'reading'), item('Focus Mode', 'focus'), line,
    // The notes' own text, then the whole window with its menus and bars.
    item('Bigger Notes Text', 'text-bigger'), item('Smaller Notes Text', 'text-smaller'), item('Normal Notes Text', 'text-normal'), line,
    { role: 'zoomIn', label: 'Enlarge Whole Window' }, { role: 'zoomOut', label: 'Reduce Whole Window' }, { role: 'resetZoom', label: 'Normal Window Size' }, line,
    { role: 'reload' }, { role: 'togglefullscreen' }, { role: 'toggleDevTools' },
  ] };
  const help = { label: mac ? 'Help' : '&Help', ...(mac ? { role: 'help' } : {}), submenu: [
    item('Keyboard Shortcuts', 'shortcuts'), ...(mac ? [] : [line, updates, line, { label: 'About Lex Outliner', click: act.about }]),
  ] };
  const app = { label: name, submenu: [{ role: 'about' }, updates, line, settings, line, { role: 'services' }, line, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, line, { role: 'quit' }] };
  return mac ? [app, file, edit, format, bullet, view, { role: 'windowMenu' }, help] : [file, edit, format, bullet, view, help];
}

module.exports = { KEYED, TICKED, accelerator, cleanMenu, template };
