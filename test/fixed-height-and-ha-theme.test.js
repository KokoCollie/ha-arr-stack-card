// The card's set height, the posters' height, the Home Assistant preset's
// colours and the paging buttons after a dashboard view is left and reopened.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCard } from './harness.js';

test('coming back to a view wires the paging buttons again', () => {
  const proto = customElements.get('arr-stack-card').prototype;
  let wired = 0;
  const card = makeCard({
    _initialized: true, _pageBtnAbort: null, _interval: 1, _fastInterval: 1, _resizeObserver: {},
    _extSearchNotify() {}, _wireVisibility() {}, _watchOverlays() {}, _wireStickyNav() {}, _haThemeSync() {},
    _wirePageButtons() { wired++; this._pageBtnAbort = new AbortController(); },
  });
  proto.connectedCallback.call(card);
  assert.equal(wired, 1);
  proto.connectedCallback.call(card);
  assert.equal(wired, 1, 'still wired: left alone');
  proto.disconnectedCallback.call(makeCardGone(card));
});
// The link to a pop-up header keeps every connected card: take this one out
function makeCardGone(card) {
  Object.assign(card, { _interval: null, _fastInterval: null, _resizeObserver: null, _backStop() {}, _clearNavWatcher() {} });
  return card;
}

test('the poster height holds a row to the width its posters take', () => {
  assert.equal(makeCard({ _config: {} })._posterCap(4), '');
  assert.equal(makeCard({ _config: { discover: { posterHeight: 0 } } })._posterCap(4), '');
  assert.equal(makeCard({ _config: { discover: { posterHeight: 150 } } })._posterCap(4), 'max-width:421px;margin-inline:auto;');
});

test('the card height reads as pixels, and anything else as automatic', () => {
  assert.equal(makeCard({ _config: { card_height: 925 } })._cardHeight, 925);
  for (const v of [undefined, null, '', 0, -5, 'auto']) assert.equal(makeCard({ _config: { card_height: v } })._cardHeight, 0);
});

test('the theme\'s colours go under what the user set', () => {
  const card = makeCard({ _haColors: () => ({ text: '234, 235, 238', accent: '122, 162, 190' }) });
  const plain = card._haStyles({ preset: 'ha' });
  assert.equal(plain.text, '234, 235, 238');
  assert.equal(plain.modal.text, '234, 235, 238');
  assert.equal(plain.modalDay.text, '234, 235, 238');
  const own = card._haStyles({ preset: 'ha', text: '#ff0000', modal: { background: '#111111' } });
  assert.equal(own.text, '#ff0000');
  assert.equal(own.accent, '122, 162, 190');
  assert.equal(own.modal.background, '#111111');
});

test('leaving the view takes the card back to its first page', () => {
  const proto = customElements.get('arr-stack-card').prototype;
  let drawn = 0;
  const root = document.createElement('div').attachShadow({ mode: 'open' });
  const card = makeCard({
    _initialized: true, _interval: 1, _fastInterval: 1, _resizeObserver: {}, shadowRoot: root,
    _rightPage: 3, _pages: { trending: 2 }, _overlay: { section: 'trending', page: 1 }, _searchActive: true, _searchQuery: 'dune',
    _extSearchNotify() {}, _wireVisibility() {}, _watchOverlays() {}, _wireStickyNav() {}, _haThemeSync() {}, _wirePageButtons() {},
  });
  card._render = () => { drawn++; };
  proto._resetView.call(card);
  assert.deepEqual([card._rightPage, card._pages, card._overlay.section, card._searchActive, card._searchQuery], [0, {}, null, false, '']);
  proto.connectedCallback.call(card);
  proto.connectedCallback.call(card);
  assert.equal(drawn, 1, 'drawn once, when it is back');
  proto.disconnectedCallback.call(makeCardGone(card));
});

test('a card of a set height does not stretch its categories to the tallest', () => {
  const root = document.createElement('div').attachShadow({ mode: 'open' });
  root.innerHTML = '<div id="col-right"><div class="rp-sections"><div class="sec-card"></div></div></div>';
  Object.defineProperty(root.querySelector('.sec-card'), 'offsetHeight', { get: () => 400 });
  const right = root.getElementById('col-right');
  right.style.setProperty('--sec-min-h', '400px');
  const card = makeCard({ shadowRoot: root, _config: { card_height: 925 }, _secMaxH: 400 });
  card._syncSecHeights();
  assert.equal(right.style.getPropertyValue('--sec-min-h'), '');
});

test('a tablet has the seasons under the description, a phone in its sheet', () => {
  const d = { id: 1, _sonarrSeries: { id: 1, tmdbId: 1, seasons: [1, 2].map(seasonNumber => ({ seasonNumber, statistics: {} })) } };
  const html = mob => makeCard({ _isMob: mob, _isNarrow: true, _callApi: async () => null })._ppSnTilesHtml(d);
  assert.match(html(false), /sn-tiles-flow/);
  assert.doesNotMatch(html(false), /sheet-chev|sn-tiles-sheet/);
  assert.match(html(true), /sn-tiles-sheet/);
  const wide = makeCard({ _isMob: false, _isNarrow: false, _callApi: async () => null })._ppSnTilesHtml(d);
  assert.match(wide, /sn-tiles-flow/, 'a desktop too');
});

// The harness answers yes to every media query it does not know
const noMotionPref = t => { const was = globalThis.matchMedia; globalThis.matchMedia = () => ({ matches: false }); t.after(() => { globalThis.matchMedia = was; }); };

test('a window fades out where nothing that looks for one finds it', t => {
  noMotionPref(t);
  const root = document.createElement('div').attachShadow({ mode: 'open' });
  const card = makeCard({ shadowRoot: root, attributes: [] });
  const o = document.createElement('div');
  o.className = 'popup-overlay';
  const anim = {};
  o.animate = () => anim;
  card._fadeWindows([{ addedNodes: [], removedNodes: [o] }]);
  assert.equal(root.querySelector('.popup-overlay'), null);
  assert.ok(root.lastElementChild.shadowRoot.contains(o));
  anim.onfinish();
  assert.equal(root.children.length, 0);
});

test('a window drawn again is left still', t => {
  noMotionPref(t);
  const root = document.createElement('div');
  document.body.appendChild(root);
  let played = 0;
  const win = () => Object.assign(document.createElement('div'), { className: 'popup-overlay', animate: () => (played++, {}) });
  const card = makeCard({ shadowRoot: root });
  const a = win(), b = win();
  a.dataset.modal = b.dataset.modal = 'detail';
  root.append(b);
  card._fadeWindows([{ addedNodes: [b], removedNodes: [a] }]);
  assert.equal(played, 0);
  card._fadeWindows([{ addedNodes: [b], removedNodes: [] }]);
  assert.equal(played, 1);
  root.remove();
});

test('a poster in a list opened waits until it can be drawn, then fades in once', async t => {
  noMotionPref(t);
  const root = document.createElement('div');
  document.body.appendChild(root);
  t.after(() => root.remove());
  const card = makeCard({ shadowRoot: root });
  let played = 0;
  const list = () => {
    root.innerHTML = '<div data-lib-modal><img src="http://x/a.jpg"></div>';
    const img = root.querySelector('img');
    img.animate = () => (played++, {});
    img.decode = async () => {};
    Object.defineProperty(img, 'complete', { value: false });
    return img;
  };
  let img = list();
  card._fadePosters([{ addedNodes: [root.firstChild], removedNodes: [] }]);
  assert.equal(img.style.opacity, '0');
  img.dispatchEvent(new window.Event('load'));
  await new Promise(r => setTimeout(r));
  assert.equal(img.style.opacity, '');
  assert.equal(played, 1);
  await new Promise(r => setTimeout(r, 340));
  const old = root.firstChild;
  img = list();
  card._fadePosters([{ addedNodes: [root.firstChild], removedNodes: [old] }]);
  assert.equal(img.style.opacity, '', 'drawn again, it stays');
});
