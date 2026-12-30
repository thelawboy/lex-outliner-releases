// The menu bar (menu.js): your shortcuts from the page, ticks, and every item doing something.
const assert = require('assert');
const { KEYED, TICKED, accelerator, cleanMenu, template } = require('../menu.js');

assert.equal(accelerator('Mod+Alt+R'), 'CmdOrCtrl+Alt+R');
assert.equal(accelerator('Mod+Shift+ArrowUp'), 'CmdOrCtrl+Shift+Up');
assert.equal(accelerator('Mod+]'), 'CmdOrCtrl+]');
assert.equal(accelerator('Mod+/'), 'CmdOrCtrl+/');
// A cleared shortcut, one without Ctrl/Cmd (it would type), or anything that isn't a shortcut: none.
for (const bad of ['', 'R', 'Alt+R', 'Mod', 'Mod+', 'Mod+Mod+R', 'Mod+Alt+Alt+R', 'Mod+é', 'Mod+Rx', 'Hyper+R', null, 3, {}, 'Mod+' + 'A'.repeat(99)]) assert.equal(accelerator(bad), '', String(bad));

const clean = cleanMenu({ keys: { rule: 'Mod+Alt+R', case: 'nonsense', quit: 'Mod+Alt+Q', __proto__: { test: 'Mod+T' } }, on: ['sidebar', 'quit', 'doc-notes'] });
assert.deepEqual(clean, { keys: { rule: 'CmdOrCtrl+Alt+R' }, on: ['doc-notes', 'sidebar'] });
for (const bad of [null, undefined, 'x', [], { keys: 'x', on: 'sidebar' }, { keys: null }]) assert.deepEqual(cleanMenu(bad), { keys: {}, on: [] });

const sent = [], acted = [];
const act = Object.fromEntries(['updates', 'backup', 'choose', 'show', 'forget', 'about'].map(k => [k, () => acted.push(k)]));
const make = (mac, state = clean) => template({ mac, name: 'Lex Outliner', files: mac ? 'Finder' : 'File Explorer', send: (c, key) => sent.push(key ? c + ' by key' : c), act, state });
const flat = t => t.flatMap(m => m.submenu || []);
for (const mac of [true, false]) {
  const t = make(mac), all = flat(t);
  assert.deepEqual(t.map(m => (m.role === 'windowMenu' ? 'Window' : m.label.replace('&', ''))), mac ? ['Lex Outliner', 'File', 'Edit', 'Format', 'Bullet', 'View', 'Window', 'Help'] : ['File', 'Edit', 'Format', 'Bullet', 'View', 'Help']);
  // Everything is a line, one of the system's own items, or does something; and nothing is there twice.
  for (const x of all) assert.ok(x.type === 'separator' || x.role || x.submenu || typeof x.click === 'function', x.label);
  const ids = all.map(x => x.id).filter(Boolean); assert.equal(new Set(ids).size, ids.length);
  for (const cmd of [...KEYED, ...TICKED]) assert.ok(ids.includes(cmd), cmd);
  // No two items share a shortcut.
  const accel = all.map(x => x.accelerator).filter(Boolean); assert.equal(new Set(accel).size, accel.length);
  const by = id => all.find(x => x.id === id);
  assert.equal(by('rule').accelerator, 'CmdOrCtrl+Alt+R'); assert.equal(by('case').accelerator, undefined);
  assert.equal(by('settings').accelerator, 'CmdOrCtrl+,'); assert.equal(by('find').accelerator, 'CmdOrCtrl+F'); assert.equal(by('print').accelerator, 'CmdOrCtrl+P');
  assert.equal(by('sidebar').checked, true); assert.equal(by('contents').checked, false); assert.equal(by('rule').type, undefined);
  by('rule').click(); assert.equal(sent.pop(), 'rule');
  by('rule').click({}, null, { triggeredByAccelerator: true }); assert.equal(sent.pop(), 'rule by key');
  const tick = { type: 'checkbox', checked: false }; by('sidebar').click(tick, null, {}); assert.equal(tick.checked, true); // only the page turns it off
  // Two kinds of bigger: the notes' text (the page's, with its shortcut) and the whole window (the system's).
  const keyed = flat(make(mac, cleanMenu({ keys: { 'text-bigger': 'Mod+Shift+.', 'text-smaller': 'Mod+Shift+,', 'text-normal': 'Mod+Shift+0' }, on: [] })));
  assert.deepEqual(['text-bigger', 'text-smaller', 'text-normal'].map(id => keyed.find(x => x.id === id).accelerator), ['CmdOrCtrl+Shift+.', 'CmdOrCtrl+Shift+,', 'CmdOrCtrl+Shift+0']);
  assert.deepEqual(all.filter(x => /zoom/i.test(x.role || '')).map(x => x.label), ['Enlarge Whole Window', 'Reduce Whole Window', 'Normal Window Size']);
  const updates = all.find(x => x.label === 'Check for Updates…'); updates.click(); assert.equal(acted.pop(), 'updates');
}
console.log('menu: ok');
