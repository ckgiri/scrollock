import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { JSDOM } from 'jsdom';
import {
  clearAllBodyScrollLocks,
  disableBodyScroll,
  enableBodyScroll,
  isLocked,
  lock,
  unlockAll,
} from '../dist/index.js';

let window;
let document;
let scrolledTo;

/** A fresh page for each test. jsdom has no layout, so sizes are set by hand. */
function page({ platform = 'Win32', userAgent = 'Mozilla/5.0 (Windows NT 10.0)', touchPoints = 0, scrollY = 0 } = {}) {
  const dom = new JSDOM(
    '<!doctype html><html><body><div id="modal"><div id="inner"></div></div><p id="page"></p></body></html>',
  );
  window = dom.window;
  document = window.document;
  Object.defineProperty(window.navigator, 'platform', { value: platform, configurable: true });
  Object.defineProperty(window.navigator, 'userAgent', { value: userAgent, configurable: true });
  Object.defineProperty(window.navigator, 'maxTouchPoints', { value: touchPoints, configurable: true });
  Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });
  Object.defineProperty(document.documentElement, 'clientWidth', { value: 1009, configurable: true }); // 15px scrollbar
  Object.defineProperty(window, 'scrollY', { value: scrollY, configurable: true });
  Object.defineProperty(window, 'scrollX', { value: 0, configurable: true });
  scrolledTo = undefined;
  window.scrollTo = (x, y) => {
    scrolledTo = { x, y, behavior: document.documentElement.style.scrollBehavior };
  };
  globalThis.window = window;
}

/** Makes an element scroll vertically: `height` visible out of `total`, scrolled to `top`. */
function scrollable(el, { height = 100, total = 300, top = 0 } = {}) {
  el.style.overflowY = 'auto';
  Object.defineProperty(el, 'clientHeight', { value: height, configurable: true });
  Object.defineProperty(el, 'scrollHeight', { value: total, configurable: true });
  Object.defineProperty(el, 'scrollTop', { value: top, configurable: true, writable: true });
}

/** Swipes from (200, 200) by dx/dy (positive dy: finger moves down) and says whether the page blocked it. */
function swipe(el, dy, { dx = 0, fingers = 1 } = {}) {
  const touches = (x, y) => Array.from({ length: fingers }, () => ({ clientX: x, clientY: y }));
  const start = new window.Event('touchstart', { bubbles: true, cancelable: true });
  Object.defineProperty(start, 'touches', { value: touches(200, 200) });
  el.dispatchEvent(start);
  const move = new window.Event('touchmove', { bubbles: true, cancelable: true });
  Object.defineProperty(move, 'touches', { value: touches(200 + dx, 200 + dy) });
  el.dispatchEvent(move);
  return move.defaultPrevented;
}

const $ = (id) => document.getElementById(id);

beforeEach(() => page());
afterEach(() => unlockAll());

describe('lock', () => {
  it('stops the page from scrolling and puts everything back', () => {
    document.body.style.cssText = 'color: red; padding-right: 10px;';
    document.documentElement.style.cssText = 'background: blue;';
    assert.equal(isLocked(), false);
    const unlock = lock($('modal'));
    assert.equal(isLocked(), true);
    assert.equal(document.documentElement.style.overflow, 'hidden');
    assert.equal(document.body.style.overflow, 'hidden');
    assert.equal(document.body.style.position, '', 'desktop does not pin the body');
    unlock();
    assert.equal(isLocked(), false);
    assert.equal(document.body.style.cssText, 'color: red; padding-right: 10px;');
    assert.equal(document.documentElement.style.cssText, 'background: blue;');
  });

  it('stacks locks: the page scrolls again after the last one', () => {
    const first = lock($('modal'));
    const second = lock();
    first();
    first(); // calling an unlock twice does nothing
    assert.equal(isLocked(), true);
    assert.equal(document.body.style.overflow, 'hidden');
    second();
    assert.equal(isLocked(), false);
    assert.equal(document.body.style.overflow, '');
  });

  it('reserves the scrollbar gap on top of existing padding, and exposes it as a CSS variable', () => {
    document.body.style.paddingRight = '10px';
    const unlock = lock();
    assert.equal(document.body.style.paddingRight, '25px');
    assert.equal(document.documentElement.style.getPropertyValue('--scrollock-gap'), '15px');
    unlock();
    assert.equal(document.body.style.paddingRight, '10px');
    assert.equal(document.documentElement.style.getPropertyValue('--scrollock-gap'), '');
  });

  it('adds the gap once for stacked locks, and not when turned off or without a scrollbar', () => {
    lock();
    lock();
    assert.equal(document.body.style.paddingRight, '15px');
    unlockAll();
    lock(null, { reserveScrollBarGap: false });
    assert.equal(document.body.style.paddingRight, '');
    unlockAll();
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 1024, configurable: true });
    lock();
    assert.equal(document.body.style.paddingRight, '');
  });

  it('adds no gap when the page already keeps a stable scrollbar gutter', () => {
    const original = window.getComputedStyle.bind(window);
    window.getComputedStyle = (el) => {
      const style = original(el);
      if (el !== document.documentElement) return style;
      return new Proxy(style, {
        get: (target, key) =>
          key === 'getPropertyValue'
            ? (name) => (name === 'scrollbar-gutter' ? 'stable' : target.getPropertyValue(name))
            : Reflect.get(target, key),
      });
    };
    lock();
    assert.equal(document.body.style.paddingRight, '');
  });
});

describe('iOS', () => {
  it('pins the body at the current scroll position and returns there without animation', () => {
    page({ platform: 'iPhone', scrollY: 640 });
    document.documentElement.style.scrollBehavior = 'smooth';
    const unlock = lock($('modal'));
    assert.equal(document.body.style.position, 'fixed');
    assert.equal(document.body.style.top, '-640px');
    assert.equal(document.body.style.width, '100%');
    unlock();
    assert.equal(document.body.style.position, '');
    assert.deepEqual(scrolledTo, { x: 0, y: 640, behavior: 'auto' });
    assert.equal(document.documentElement.style.scrollBehavior, 'smooth');
  });

  it('recognises iPadOS, which reports itself as a Mac with a touch screen', () => {
    page({ platform: 'MacIntel', touchPoints: 5 });
    lock();
    assert.equal(document.body.style.position, 'fixed');
  });

  it('does not pin a desktop Mac', () => {
    page({ platform: 'MacIntel', touchPoints: 0 });
    lock();
    assert.equal(document.body.style.position, '');
    unlockAll();
    assert.equal(scrolledTo, undefined, 'no scroll jump on desktop');
  });
});

describe('touch', () => {
  it('blocks touch scrolling outside the locked element', () => {
    lock($('modal'));
    assert.equal(swipe($('page'), -50), true);
  });

  it('lets the locked element scroll, but not past its ends (no scroll chaining)', () => {
    const modal = $('modal');
    lock(modal);
    scrollable(modal, { top: 100 });
    assert.equal(swipe(modal, -50), false, 'middle, finger up');
    assert.equal(swipe(modal, 50), false, 'middle, finger down');
    scrollable(modal, { top: 0 });
    assert.equal(swipe(modal, 50), true, 'at the top, finger down');
    assert.equal(swipe(modal, -50), false, 'at the top, finger up');
    scrollable(modal, { top: 200 });
    assert.equal(swipe(modal, -50), true, 'at the bottom, finger up');
  });

  it('lets nested scroll areas inside the locked element scroll', () => {
    lock($('modal'));
    scrollable($('inner'), { top: 50 });
    assert.equal(swipe($('inner'), -30), false);
  });

  it('handles horizontal scrolling, like carousels', () => {
    const inner = $('inner');
    lock($('modal'));
    inner.style.overflowX = 'auto';
    Object.defineProperty(inner, 'clientWidth', { value: 100, configurable: true });
    Object.defineProperty(inner, 'scrollWidth', { value: 400, configurable: true });
    Object.defineProperty(inner, 'scrollLeft', { value: 0, configurable: true });
    assert.equal(swipe(inner, 0, { dx: -60 }), false, 'swipe left shows more');
    assert.equal(swipe(inner, 0, { dx: 60 }), true, 'already at the left edge');
  });

  it('does not let an element without overflow scroll', () => {
    const modal = $('modal');
    lock(modal);
    Object.defineProperty(modal, 'clientHeight', { value: 100, configurable: true });
    Object.defineProperty(modal, 'scrollHeight', { value: 300, configurable: true });
    assert.equal(swipe(modal, -50), true, 'overflow is visible, so moving it would scroll the page');
  });

  it('keeps pinch zoom, and honours allowTouchMove', () => {
    lock($('modal'), { allowTouchMove: (el) => el.id === 'page' });
    assert.equal(swipe($('page'), -50), false);
    unlockAll();
    lock($('modal'));
    assert.equal(swipe($('page'), -50, { fingers: 2 }), false, 'two fingers');
  });

  it('stops listening after unlock', () => {
    lock($('modal'))();
    assert.equal(swipe($('page'), -50), false);
  });
});

describe('body-scroll-lock compatible API', () => {
  it('locks per element, ignores repeats, and unlocks per element', () => {
    const modal = $('modal');
    const other = $('inner');
    disableBodyScroll(modal);
    disableBodyScroll(modal);
    disableBodyScroll(other);
    assert.equal(document.body.style.overflow, 'hidden');
    assert.equal(document.body.style.paddingRight, '', 'no gap by default, as in body-scroll-lock');
    enableBodyScroll(modal);
    assert.equal(isLocked(), true);
    enableBodyScroll(other);
    assert.equal(isLocked(), false);
  });

  it('reserveScrollBarGap and clearAllBodyScrollLocks', () => {
    disableBodyScroll($('modal'), { reserveScrollBarGap: true });
    assert.equal(document.body.style.paddingRight, '15px');
    disableBodyScroll($('inner'));
    clearAllBodyScrollLocks();
    assert.equal(isLocked(), false);
    assert.equal(document.body.style.paddingRight, '');
  });

  it('works without an element, which body-scroll-lock refused', () => {
    disableBodyScroll(null);
    assert.equal(isLocked(), true);
    enableBodyScroll(null);
    assert.equal(isLocked(), false);
  });

  it('keeps the two APIs apart', () => {
    const modal = $('modal');
    const unlock = lock(modal);
    enableBodyScroll(modal);
    assert.equal(isLocked(), true, 'enableBodyScroll does not remove a lock() lock');
    unlock();
  });
});

describe('server-side rendering', () => {
  it('does nothing without a browser', () => {
    delete globalThis.window;
    const unlock = lock({});
    unlock();
    disableBodyScroll({});
    enableBodyScroll({});
    clearAllBodyScrollLocks();
    assert.equal(isLocked(), false);
  });
});
