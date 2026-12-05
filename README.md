<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/ckgiri/scrollock/main/assets/logo-dark.svg">
  <img src="https://raw.githubusercontent.com/ckgiri/scrollock/main/assets/logo.svg" alt="scrollock logo" width="96" height="96">
</picture>

# scrollock

### Stop the page from scrolling behind your modal

Lock page scrolling while a modal, drawer or menu is open, and let the modal itself scroll.<br>
Works on iOS Safari, keeps the layout from jumping, and fits any framework. A drop-in replacement for body-scroll-lock.

[![npm version](https://img.shields.io/npm/v/scrollock?color=cb3837&logo=npm)](https://www.npmjs.com/package/scrollock)
![Size](https://img.shields.io/badge/gzipped-1.2%20kB-brightgreen)
![Zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

**iOS Safari** · **no layout shift** · **nested scroll areas** · **stacked modals** · **SSR-safe** · **any framework**

[Quick start](#-quick-start) · [Why](#-why-scrollock) · [Frameworks](#-frameworks) · [Coming from body-scroll-lock](#-coming-from-body-scroll-lock) · [API](#-api) · [How it works](#-how-it-works) · [FAQ](#-faq)

</div>

---

## 🚀 Quick start

```sh
npm install scrollock
```

```js
import { lock } from 'scrollock';

const unlock = lock(modal); // the page stops scrolling; `modal` and anything inside it still scrolls
// ...
unlock(); // the page scrolls again, at exactly the same position
```

That's the whole API for most apps. Pass the element that should keep scrolling (the modal's scrollable content), or nothing at all.

## 🎯 Why scrollock?

Stopping a page from scrolling sounds like one line of CSS, `overflow: hidden`, until you try it:

| Problem                                                                        | scrollock                                                                                                |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| 📱 iOS Safari keeps scrolling the page under `overflow: hidden`                | Pins the page in place and puts it back where it was, with no jump                                       |
| ↔️ The page shifts sideways when the scrollbar disappears                      | Adds the scrollbar's width as padding, on top of padding you already have, and exposes `--scrollock-gap` |
| 🔗 Reaching the end of the modal starts scrolling the page ("scroll chaining") | Touch scrolling stops at the modal's edges                                                               |
| 🪆 Scroll areas inside the modal (lists, carousels) stop working               | Nested vertical and horizontal scroll areas keep working                                                 |
| 🥞 A modal opens over a drawer, then closes and unlocks everything             | Locks stack: the page scrolls again only when the last one is removed                                    |
| 🤏 Pinch zoom stops working                                                    | Two-finger gestures are never blocked                                                                    |
| 🖥️ Crashes during server-side rendering                                        | Does nothing on the server                                                                               |

About 1.2 kB minified and gzipped, no dependencies, typed, and tested in real Chromium (desktop and touch) and WebKit (iPhone) on every change.

## 🧩 Frameworks

scrollock is plain JavaScript, so it works with every framework. Here are the usual patterns.

**React**

```jsx
import { useEffect, useRef } from 'react';
import { lock } from 'scrollock';

function Modal({ open, children }) {
  const ref = useRef(null);
  useEffect(() => (open ? lock(ref.current) : undefined), [open]);
  return open ? (
    <div ref={ref} className="modal">
      {children}
    </div>
  ) : null;
}
```

**Vue**

```vue
<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue';
import { lock } from 'scrollock';

const props = defineProps({ open: Boolean });
const el = ref(null);
let unlock;
const update = (open) => {
  unlock?.();
  unlock = open ? lock(el.value) : undefined;
};
watch(() => props.open, update, { flush: 'post' }); // after the DOM update, so el exists
onMounted(() => update(props.open));
onUnmounted(() => unlock?.());
</script>

<template>
  <div v-if="open" ref="el" class="modal"><slot /></div>
</template>
```

**Svelte**

```svelte
<script>
  import { lock } from 'scrollock';
  const scrollLock = (node) => ({ destroy: lock(node) });
</script>

{#if open}<div class="modal" use:scrollLock>...</div>{/if}
```

**Native `<dialog>`**

```js
dialog.showModal();
const unlock = lock(dialog);
dialog.addEventListener('close', unlock, { once: true });
```

**From a CDN**

```html
<script type="module">
  import { lock } from 'https://esm.sh/scrollock@1';
</script>
```

## 🔁 Coming from body-scroll-lock

[body-scroll-lock](https://github.com/willmcpo/body-scroll-lock) is still downloaded about 2.8 million times a week, but its last release was in 2021. Its `latest` tag points to a beta (`4.0.0-beta.0`), so a plain `npm install body-scroll-lock` installs that beta.

scrollock has the same three functions, so switching is a one-line change:

```diff
- import { disableBodyScroll, enableBodyScroll, clearAllBodyScrollLocks } from 'body-scroll-lock';
+ import { disableBodyScroll, enableBodyScroll, clearAllBodyScrollLocks } from 'scrollock';
```

The options are the same (`reserveScrollBarGap`, `allowTouchMove`) and so are the defaults, so nothing changes until you want it to. What you get in addition:

- **Padding is added, not replaced.** With `reserveScrollBarGap`, body-scroll-lock replaces the body's existing right padding with the scrollbar width; scrollock adds to it. This was measured in a real browser in this repository's tests.
- **Your touch handlers are left alone.** body-scroll-lock sets `ontouchstart` and `ontouchmove` on your element, replacing any you had; scrollock uses listeners on the document.
- **The page is locked on iOS too,** not only touch moves on the target; the scroll position is restored on unlock, even with `scroll-behavior: smooth`.
- **Locking without an element works,** for menus and overlays that don't scroll.
- **The whole page is locked** (`html` and `body`), so layouts that scroll the root element stay put.
- **A simpler API** when you want it: `lock()` returns its own `unlock`, and reserves the scrollbar gap by default.

## 🔌 API

```ts
import { lock, unlockAll, isLocked } from 'scrollock';
```

| Function                              | What it does                                                                                                                          |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `lock(target?, options?)`             | Locks page scrolling and returns `unlock()`. `target` (optional) is the element that keeps scrolling. Calling `unlock` twice is safe. |
| `unlockAll()`                         | Removes every lock, for example on route changes.                                                                                     |
| `isLocked()`                          | `true` while any lock is active.                                                                                                      |
| `disableBodyScroll(target, options?)` | body-scroll-lock compatible: locks, once per element.                                                                                 |
| `enableBodyScroll(target)`            | body-scroll-lock compatible: removes the lock made for `target`.                                                                      |
| `clearAllBodyScrollLocks()`           | body-scroll-lock compatible: same as `unlockAll()`.                                                                                   |

**Options**

| Option                | Default                                                | Description                                                                       |
| --------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------- |
| `reserveScrollBarGap` | `true` for `lock()`, `false` for `disableBodyScroll()` | Pad the page where the scrollbar was, so content does not shift sideways.         |
| `allowTouchMove`      |                                                        | `(el) => boolean`: let touch moves through on matching elements outside `target`. |

**Fixed headers and other `position: fixed` elements** don't get the body's padding. Use the CSS variable scrollock sets while the scrollbar gap is reserved:

```css
.header {
  padding-right: var(--scrollock-gap, 0px);
}
```

## ⚙️ How it works

- **Everywhere:** `overflow: hidden` on both `html` and `body`. The scrollbar width is measured first and, if it is reserved, added to the body's existing right padding. Pages that already use `scrollbar-gutter: stable` keep their gutter and get no extra padding.
- **iOS and iPadOS:** Safari ignores `overflow: hidden` for touch scrolling, so the body is pinned with `position: fixed` at the current offset (nothing moves on screen) and the scroll position is restored on unlock.
- **Touch screens:** a single `touchmove` listener on the document blocks scrolling, except inside the locked element and any scroll area within it that can still move in that direction. This also stops scroll chaining at the edges. Multi-touch gestures pass through.
- **Unlocking** puts back the exact inline styles `html` and `body` had before, and removes the listeners.

## ❓ FAQ

<details>
<summary><b>Can't I just use <code>overflow: hidden</code> or <code>html:has(dialog[open])</code>?</b></summary>

For a simple desktop page, often yes. CSS alone does not reserve the scrollbar gap (the page shifts sideways), does not stop touch scrolling from chaining out of the modal on every mobile browser, and older iOS versions scroll the page anyway. scrollock handles those cases for 1.2 kB.

</details>

<details>
<summary><b>Does it work with React Server Components, Next.js, Nuxt, SvelteKit?</b></summary>

Yes. All functions do nothing when there is no `window`, so importing scrollock on the server is safe. Call `lock()` in an effect or event handler, where the element exists.

</details>

<details>
<summary><b>Does it support CommonJS?</b></summary>

scrollock is an ES module. Bundlers (Vite, webpack, Next.js, esbuild) handle it out of the box, and Node 22+ can `require()` it. For older Node setups, use `import()`.

</details>

<details>
<summary><b>Why does the scroll position jump on iOS when I unlock?</b></summary>

It shouldn't: scrollock restores the position without animation, even when the page uses `scroll-behavior: smooth`. If you change `html` or `body` inline styles while locked, those changes are undone on unlock, because the styles from before the lock are put back. Please [open an issue](https://github.com/ckgiri/scrollock/issues/new?template=bug.yml) with the device and iOS version if you still see a jump.

</details>

## 🤝 Contributing

Browser quirks, devices that behave differently and framework recipes are all welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

### Contributors

<a href="https://github.com/ckgiri/scrollock/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=ckgiri/scrollock" alt="Contributors" />
</a>

## 💖 Sponsors

scrollock is free and always will be. **[Become a sponsor →](https://github.com/sponsors/ckgiri)**

## License

[MIT](LICENSE)
