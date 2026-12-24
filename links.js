// Which window a link or a menu command goes to, kept apart from Electron so it can be tested with plain Node
// (test/links.test.cjs).
const HOME = 'https://lex.nicholasgirard.com/';
const HOST = new URL(HOME).host;
// Sites a page may open inside the app (Open in Overleaf posts a form to a new window); anything else opens in your browser.
const INSIDE = new Set([HOST, 'www.overleaf.com', 'overleaf.com']);
const parse = url => { try { return new URL(url); } catch { return null; } };
const web = u => !!u && (u.protocol === 'https:' || u.protocol === 'http:');

/** Where a new window's address opens: 'inside' the app, in the 'browser', or not at all ('no'). */
function newWindow(url) {
  const u = parse(url); if (!web(u)) return 'no';
  return u.protocol === 'https:' && INSIDE.has(u.host) ? 'inside' : 'browser';
}
/**
 * Following a link in the same window: 'stay', 'browser' or 'no'. The app's own window only ever shows the app. An
 * Overleaf window may go to any secure page, since signing in to Overleaf passes through Google's or a school's.
 */
function follow(url, home) {
  const u = parse(url); if (!web(u)) return 'no';
  if (home) return u.protocol === 'https:' && u.host === HOST ? 'stay' : 'browser';
  return u.protocol === 'https:' ? 'stay' : 'no';
}
/** The app's window a menu command is for: the one in front, or, with an Overleaf window in front, the app's own. */
const appWindow = (focused, homes) => (homes.includes(focused) ? focused : homes[0] || null);

module.exports = { HOME, HOST, newWindow, follow, appWindow };
