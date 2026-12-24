// Which window a link or a menu command goes to (links.js).
const assert = require('assert');
const { newWindow, follow, appWindow } = require('../links.js');

// New windows: Overleaf inside the app, other sites in the browser, anything that isn't a web page nowhere.
assert.equal(newWindow('https://www.overleaf.com/docs'), 'inside');
assert.equal(newWindow('https://www.law.cornell.edu/rules/fre'), 'browser');
assert.equal(newWindow('http://www.overleaf.com/docs'), 'browser');
assert.equal(newWindow('https://www.overleaf.com.example.org/'), 'browser');
for (const bad of ['file:///etc/passwd', 'javascript:alert(1)', 'smb://host/share', 'not a url', '']) { assert.equal(newWindow(bad), 'no'); assert.equal(follow(bad, true), 'no'); assert.equal(follow(bad, false), 'no'); }
// The app's window only shows the app.
assert.equal(follow('https://lex.nicholasgirard.com/?x', true), 'stay');
assert.equal(follow('https://www.overleaf.com/project', true), 'browser');
// An Overleaf window can sign in through Google or a school, on secure pages only.
assert.equal(follow('https://www.overleaf.com/project', false), 'stay');
assert.equal(follow('https://accounts.google.com/o/oauth2', false), 'stay');
assert.equal(follow('http://example.org/', false), 'no');
// Back Up Now with an Overleaf window in front goes to the app's window; with two app windows, to the one in front.
const a = { a: 1 }, b = { b: 1 }, overleaf = {};
assert.equal(appWindow(overleaf, [a]), a);
assert.equal(appWindow(null, [a]), a);
assert.equal(appWindow(b, [a, b]), b);
assert.equal(appWindow(overleaf, []), null);
console.log('links.js: all passed');
