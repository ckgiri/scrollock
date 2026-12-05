# Changelog

All notable changes to scrollock are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [semantic versioning](https://semver.org/).

## [1.0.0] - 2026-12-05

First public release.

### Added

- `lock(target?, options?)`: locks page scrolling and returns `unlock()`. Locks stack; the page scrolls again when the last one is removed.
- `unlockAll()` and `isLocked()`.
- body-scroll-lock compatible API: `disableBodyScroll`, `enableBodyScroll`, `clearAllBodyScrollLocks`, with the same options (`reserveScrollBarGap`, `allowTouchMove`) and defaults.
- iOS and iPadOS: the body is pinned in place and the scroll position restored on unlock, even with `scroll-behavior: smooth`.
- Scrollbar gap: added to the body's existing padding, skipped with `scrollbar-gutter: stable`, and exposed as `--scrollock-gap` for fixed elements.
- Touch: scrolling is blocked outside the locked element, nested vertical and horizontal scroll areas keep working, scroll chaining stops at the edges, and pinch zoom is never blocked.
- Safe during server-side rendering. About 1.2 kB minified and gzipped, zero dependencies, typed.
- Tests in jsdom, and in real Chromium (desktop and touch) and WebKit (iPhone emulation).

[1.0.0]: https://github.com/ckgiri/scrollock/releases/tag/v1.0.0
