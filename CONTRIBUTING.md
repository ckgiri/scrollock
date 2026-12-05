# Contributing to scrollock

Thanks for helping. Small, focused pull requests are the easiest to review.

## Good first contributions

- **A device or browser that behaves differently.** Open an issue with the device, OS and browser version, and a minimal page that shows it. A failing test in `test/browser/run.mjs` is even better.
- **A framework recipe** for the README: Angular, Solid, Qwik, Alpine, web components.
- **A body-scroll-lock difference** that breaks a drop-in switch. Compatibility matters: existing users should only have to change the import.

## Project layout

- `src/index.ts` is the whole library.
- `test/scrollock.test.js` runs in jsdom: every branch, with sizes and touch events set by hand.
- `test/browser/run.mjs` runs in real browsers with Playwright: Chromium on desktop (with real scrollbars) and with touch, and WebKit with iPhone emulation.
- `scripts/size.mjs` fails the build if the minified and gzipped size grows past the limit.

## Setup

```sh
git clone https://github.com/ckgiri/scrollock.git
cd scrollock
npm install
npx playwright-core install chromium webkit   # once, for the browser tests
npm test
npm run test:browser
```

## Checks

`npm run check` runs lint, formatting, types, tests with coverage, the size limit and the package checks. CI also runs the browser tests.

## Rules of thumb

- No runtime dependencies. Every byte counts: check `npm run size` after a change.
- Never leave the page changed after the last unlock: inline styles and listeners must be exactly as before.
- Keep the body-scroll-lock functions working the way they did there.

## Releasing

Maintainers: bump the version in `package.json`, add a CHANGELOG entry, commit, then push a tag `vX.Y.Z`. The release workflow checks, publishes to npm and creates the GitHub release.
