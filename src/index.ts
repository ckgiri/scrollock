/**
 * scrollock: lock page scrolling while a modal, drawer or menu is open.
 *
 * ```js
 * import { lock } from 'scrollock';
 *
 * const unlock = lock(modal); // the page stops scrolling, the modal still scrolls
 * unlock();                   // everything back as it was, at the same scroll position
 * ```
 *
 * Also a drop-in replacement for body-scroll-lock: `disableBodyScroll`, `enableBodyScroll`, `clearAllBodyScrollLocks`.
 */

export interface LockOptions {
  /**
   * Add padding where the scrollbar was, so the page does not shift sideways when it disappears.
   * Default `true` for `lock()`, `false` for `disableBodyScroll()` (as in body-scroll-lock).
   */
  reserveScrollBarGap?: boolean;
  /** Return true to let touch moves through on an element, e.g. a scrollable area outside the locked element. */
  allowTouchMove?: (el: Element) => boolean | undefined;
}

/** Options of body-scroll-lock, accepted as they are. */
export type BodyScrollOptions = LockOptions;

interface Lock {
  target: Element | null | undefined;
  options: LockOptions;
  compat: boolean;
}

interface Saved {
  html: string;
  body: string;
  x: number;
  y: number;
  ios: boolean;
}

let locks: Lock[] = [];
let saved: Saved | undefined;
let gap = 0;
let padded = false;
let startX = 0;
let startY = 0;

const browser = (): boolean => typeof window !== 'undefined' && typeof window.document !== 'undefined';

/** iOS and iPadOS (which reports itself as a Mac with a touch screen) ignore overflow: hidden on touch scrolling. */
function isIos(): boolean {
  const { platform, userAgent, maxTouchPoints } = window.navigator;
  return /iP(?:ad|hone|od)/.test(platform + userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1);
}

/** Whether `el` can still scroll in the direction of the finger's movement (dx, dy: positive means finger moved right/down). */
function canScroll(el: Element, dx: number, dy: number): boolean {
  const style = window.getComputedStyle(el);
  const y = Math.abs(dy) >= Math.abs(dx);
  const [overflow, offset, size, total, move] = y
    ? [style.overflowY, el.scrollTop, el.clientHeight, el.scrollHeight, dy]
    : [style.overflowX, el.scrollLeft, el.clientWidth, el.scrollWidth, dx];
  if (!/auto|scroll|overlay/.test(overflow) || total <= size) return false;
  // Finger down (or right) shows content above: needs room above. Finger up: needs room below.
  return move > 0 ? offset > 0 : Math.ceil(offset + size) < total;
}

function onTouchStart(event: TouchEvent): void {
  const touch = event.touches[0];
  if (touch) {
    startX = touch.clientX;
    startY = touch.clientY;
  }
}

/** Blocks touch scrolling everywhere except inside locked elements that can still scroll that way. */
function onTouchMove(event: TouchEvent): void {
  const touch = event.touches[0];
  if (!touch || event.touches.length > 1) return; // pinch zoom stays possible
  const target = event.target instanceof window.Element ? event.target : null;
  if (target && locks.some((l) => l.options.allowTouchMove?.(target))) return;
  const dx = touch.clientX - startX;
  const dy = touch.clientY - startY;
  for (const l of locks) {
    if (!l.target || !target || !l.target.contains(target)) continue;
    // Walk from the touched element up to the locked one: a nested scroll area that can still move wins.
    for (let el: Element | null = target; el; el = el === l.target ? null : el.parentElement) {
      if (canScroll(el, dx, dy)) return;
    }
  }
  if (event.cancelable) event.preventDefault();
}

function apply(): void {
  const doc = window.document;
  const html = doc.documentElement;
  const body = doc.body;
  if (!saved) {
    // Measure before hiding anything: afterwards the scrollbar is gone.
    const gutter = window.getComputedStyle(html).getPropertyValue('scrollbar-gutter');
    gap = gutter.includes('stable') ? 0 : Math.max(0, window.innerWidth - html.clientWidth);
    saved = {
      html: html.style.cssText,
      body: body.style.cssText,
      x: window.scrollX,
      y: window.scrollY,
      ios: isIos(),
    };
    html.style.overflow = body.style.overflow = 'hidden';
    if (saved.ios) {
      // Safari on iOS scrolls the page under overflow: hidden. Pinning the body stops it; the scroll position is
      // kept by moving the body up, and put back on unlock, so nothing jumps.
      Object.assign(body.style, {
        position: 'fixed',
        top: `${-saved.y}px`,
        left: `${-saved.x}px`,
        right: '0',
        width: '100%',
      });
    }
    doc.addEventListener('touchstart', onTouchStart, { passive: true });
    doc.addEventListener('touchmove', onTouchMove, { passive: false });
  }
  const reserve = locks.some((l) => l.options.reserveScrollBarGap ?? !l.compat);
  if (reserve && gap > 0 && !padded) {
    padded = true;
    // Fixed headers can use var(--scrollock-gap, 0px) to stay in place too.
    const padding = parseFloat(window.getComputedStyle(body).paddingRight) || 0;
    body.style.paddingRight = `${padding + gap}px`;
    html.style.setProperty('--scrollock-gap', `${gap}px`);
  }
}

function restore(): void {
  if (!saved) return;
  const doc = window.document;
  const html = doc.documentElement;
  doc.removeEventListener('touchstart', onTouchStart);
  doc.removeEventListener('touchmove', onTouchMove);
  html.style.cssText = saved.html;
  doc.body.style.cssText = saved.body;
  if (saved.ios) {
    // Jump straight back, even when the page uses scroll-behavior: smooth.
    const behavior = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    window.scrollTo(saved.x, saved.y);
    html.style.scrollBehavior = behavior;
  }
  saved = undefined;
  padded = false;
}

function remove(predicate: (l: Lock) => boolean): void {
  locks = locks.filter((l) => !predicate(l));
  if (locks.length === 0) restore();
}

/**
 * Locks page scrolling. `target` is the element that should still scroll (a modal's content); it can be left out.
 * Returns a function that removes this lock. Locks stack: the page scrolls again when the last one is removed.
 */
export function lock(target?: Element | null, options: LockOptions = {}): () => void {
  if (!browser()) return () => undefined;
  const entry: Lock = { target, options, compat: false };
  locks = [...locks, entry];
  apply();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    remove((l) => l === entry);
  };
}

/** Removes every lock and restores the page. */
export function unlockAll(): void {
  if (browser()) remove(() => true);
}

/** Whether page scrolling is locked right now. */
export function isLocked(): boolean {
  return locks.length > 0;
}

// ------------------------------------------------------------ body-scroll-lock compatible API

/** Same as body-scroll-lock: locks page scrolling, letting `targetElement` scroll. Calling it twice for one element does nothing. */
export function disableBodyScroll(targetElement: Element | null | undefined, options: BodyScrollOptions = {}): void {
  if (!browser()) return;
  if (targetElement && locks.some((l) => l.compat && l.target === targetElement)) return;
  locks = [...locks, { target: targetElement, options, compat: true }];
  apply();
}

/** Same as body-scroll-lock: removes the lock made for `targetElement`. */
export function enableBodyScroll(targetElement: Element | null | undefined): void {
  if (browser()) remove((l) => l.compat && l.target === targetElement);
}

/** Same as body-scroll-lock: removes every lock. */
export function clearAllBodyScrollLocks(): void {
  unlockAll();
}
