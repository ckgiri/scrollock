// Real-browser checks that jsdom cannot do: real layout, real scrollbars, real touch scrolling.
// Chromium (desktop and touch) and WebKit with iPhone emulation. Run with `npm run test:browser`.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium, devices, webkit } from 'playwright-core';

const bundle = (
  await build({
    entryPoints: [new URL('../../dist/index.js', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')],
    bundle: true,
    format: 'iife',
    globalName: 'scrollock',
    write: false,
  })
).outputFiles[0].text;

const HTML = `<!doctype html>
<html><head><meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  body { margin: 0; font: 16px sans-serif; }
  .tall { height: 5000px; background: linear-gradient(#fff, #ccc); }
  #bar { position: fixed; top: 0; left: 0; right: 0; height: 40px; }
  #modal { position: fixed; top: 50px; left: 20px; width: 300px; height: 300px; overflow-y: auto; background: #eef; }
  #modal .content { height: 2000px; }
</style></head>
<body><div id="bar"></div><div class="tall"></div><div id="modal"><div class="content"></div></div></body></html>`;

let failures = 0;
async function test(name, fn) {
  try {
    await fn();
    console.log(`  ✔ ${name}`);
  } catch (error) {
    failures++;
    console.log(`  ✖ ${name}\n    ${error.message.split('\n').join('\n    ')}`);
  }
}

async function open(browserType, contextOptions = {}) {
  // Headless Chromium hides scrollbars by default; real ones are needed to check the layout does not shift.
  const browser = await browserType.launch(
    browserType === chromium ? { ignoreDefaultArgs: ['--hide-scrollbars'] } : {},
  );
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  await page.setContent(HTML);
  await page.addScriptTag({ content: bundle });
  return { browser, page };
}

const scrollY = (page) => page.evaluate(() => window.scrollY);
const bodyWidth = (page) => page.evaluate(() => document.querySelector('.tall').getBoundingClientRect().width);

console.log('chromium, desktop');
{
  const { browser, page } = await open(chromium, { viewport: { width: 1000, height: 700 } });
  await page.evaluate(() => window.scrollTo(0, 1200));

  await test('the page does not scroll with the wheel while locked; the modal does', async () => {
    const scrollbar = await page.evaluate(() => window.innerWidth - document.documentElement.clientWidth);
    assert.ok(scrollbar > 0, 'no visible scrollbar, so the layout shift check below would prove nothing');
    const width = await bodyWidth(page);
    await page.evaluate(() => (window.unlock = scrollock.lock(document.getElementById('modal'))));
    await page.mouse.move(700, 500); // over the page, outside the modal
    await page.mouse.wheel(0, 800);
    await page.waitForTimeout(500);
    assert.equal(await scrollY(page), 1200, 'page moved');
    await page.mouse.move(150, 200); // over the modal
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(500);
    assert.ok((await page.evaluate(() => document.getElementById('modal').scrollTop)) > 0, 'modal did not scroll');
    assert.equal(await bodyWidth(page), width, 'content shifted sideways when the scrollbar disappeared');
  });

  await test('the gap is added to padding the page already has', async () => {
    await page.evaluate(() => {
      window.unlock();
      document.body.style.paddingRight = '24px';
    });
    const width = await bodyWidth(page);
    await page.evaluate(() => (window.unlock = scrollock.lock(document.getElementById('modal'))));
    assert.equal(await bodyWidth(page), width, 'content width changed: existing padding was replaced');
  });

  await test('unlock restores scrolling at the same position', async () => {
    await page.evaluate(() => window.unlock());
    assert.equal(await scrollY(page), 1200);
    await page.mouse.move(700, 500);
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(500);
    assert.ok((await scrollY(page)) > 1200, 'page did not scroll after unlock');
  });
  await browser.close();
}

console.log('chromium, touch screen');
{
  const { browser, page } = await open(chromium, {
    viewport: { width: 400, height: 700 },
    hasTouch: true,
    isMobile: true,
  });
  await page.evaluate(() => window.scrollTo(0, 1000));
  const cdp = await page.context().newCDPSession(page);
  // Real touch events, one finger dragged from y to y + distance (negative: finger moves up, content scrolls down).
  async function swipe(x, y, distance) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 12; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y: y + (distance * i) / 12 }],
      });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  await test('baseline: a touch swipe scrolls the page when nothing is locked', async () => {
    await swipe(200, 600, -300);
    await page.waitForTimeout(500);
    assert.ok((await scrollY(page)) > 1000, 'touch simulation does not scroll; the checks below would prove nothing');
    await page.evaluate(() => window.scrollTo(0, 1000));
  });

  await test('a touch swipe outside the modal does not scroll the page', async () => {
    await page.evaluate(() => (window.unlock = scrollock.lock(document.getElementById('modal'))));
    await swipe(200, 600, -400);
    await page.waitForTimeout(500);
    assert.equal(await scrollY(page), 1000);
  });

  await test('a touch swipe inside the modal scrolls the modal, not the page', async () => {
    await swipe(150, 250, -150);
    await page.waitForTimeout(500);
    assert.ok((await page.evaluate(() => document.getElementById('modal').scrollTop)) > 0, 'modal did not scroll');
    assert.equal(await scrollY(page), 1000);
  });

  await test('swiping past the top of the modal does not drag the page (no scroll chaining)', async () => {
    await page.evaluate(() => (document.getElementById('modal').scrollTop = 0));
    await swipe(150, 100, 250);
    await page.waitForTimeout(500);
    assert.equal(await scrollY(page), 1000);
  });

  await test('after unlock, touch scrolling works again', async () => {
    await page.evaluate(() => window.unlock());
    await swipe(200, 600, -300);
    await page.waitForTimeout(500);
    assert.ok((await scrollY(page)) > 1000);
  });
  await browser.close();
}

console.log('webkit, iPhone');
{
  const { browser, page } = await open(webkit, devices['iPhone 15']);
  await page.evaluate(() => window.scrollTo(0, 1500));

  await test('locking keeps the page where it was on screen', async () => {
    const before = await page.evaluate(() => document.querySelector('.tall').getBoundingClientRect().top);
    await page.evaluate(() => (window.unlock = scrollock.lock(document.getElementById('modal'))));
    const after = await page.evaluate(() => document.querySelector('.tall').getBoundingClientRect().top);
    assert.equal(after, before, 'the page jumped when locked');
  });

  await test('unlocking returns to the same scroll position, even with smooth scrolling', async () => {
    await page.evaluate(() => window.unlock());
    await page.evaluate(() => {
      document.documentElement.style.scrollBehavior = 'smooth';
      window.unlock = scrollock.lock(document.getElementById('modal'));
    });
    await page.evaluate(() => window.unlock());
    assert.equal(await scrollY(page), 1500);
    assert.equal(await page.evaluate(() => document.documentElement.style.scrollBehavior), 'smooth');
  });
  await browser.close();
}

if (failures > 0) {
  console.log(`\n${failures} browser check(s) failed`);
  process.exitCode = 1;
} else {
  console.log('\nall browser checks passed');
}
