'use strict';

// Exercise the real demo UI with an in-memory native bridge. Motion is measured
// from painted values, independently of animation names and CSS classes.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright');

const url = pathToFileURL(path.join(__dirname, 'ui', 'index.html')).href;
const stats = ['8/8', '48', '32', '12ms'];

async function check(browser, windows) {
  const page = await browser.newPage({
    offline: true, reducedMotion: 'no-preference', viewport: { width: 1280, height: 820 },
  });
  const errors = [], calls = [];
  let navigations = 0;
  page.setDefaultTimeout(5000);
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations++; });
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('websocket', socket => errors.push(socket.url()));
  await page.route(/^https?:\/\//, route => { errors.push(route.request().url()); return route.abort(); });
  await page.exposeFunction('stubRequest', body => {
    calls.push(body);
    if (body.action === 'loadServer') return { status: 200, data: null };
    errors.push('Unexpected request: ' + body.action);
    return { status: 400 };
  });
  await page.addInitScript(useWindows => {
    if (useWindows) {
      let receive;
      window.chrome ||= {};
      window.chrome.webview = {
        addEventListener(type, cb) { if (type === 'message') receive = cb; },
        async postMessage({ id, ...body }) {
          receive({ data: { id, response: await window.stubRequest(body) } });
        },
      };
    } else {
      window.webkit = { messageHandlers: { mcc: { postMessage: body => window.stubRequest(body) } } };
    }
  }, windows);
  await page.goto(url);
  await page.waitForSelector('#server:enabled');
  await page.evaluate(() => document.fonts.ready);

  async function observe(trigger, region, reduced, dashboard = false) {
    const result = await page.evaluate(async ({ trigger, region, dashboard }) => {
      const previous = new Set(document.getAnimations());
      const samples = new Map(), values = new Set();
      // Start sampling in the same task as the action, including on slow hosts.
      document.querySelector(trigger).click();
      const start = performance.now();
      let frames = 0, pending = false;
      do {
        const area = document.querySelector(region);
        pending = false;
        if (dashboard) {
          const numbers = [...document.querySelectorAll('main [data-page] strong')]
            .map(el => el.textContent.replace(/\s+/g, ''));
          if (numbers.length) values.add(numbers.join('|'));
        }
        for (const animation of document.getAnimations()) {
          const effect = animation.effect, target = effect?.target;
          if (!area || previous.has(animation) || !(target instanceof Element) ||
              !(area.contains(target) || target.contains(area))) continue;
          const timing = effect.getComputedTiming();
          if (timing.duration <= 1 || animation.playState === 'finished') continue;
          const rect = target.getBoundingClientRect();
          if (!rect.width || !rect.height || rect.bottom <= 0 || rect.top >= innerHeight ||
              rect.right <= 0 || rect.left >= innerWidth) continue;
          const style = getComputedStyle(target);
          if (style.visibility !== 'visible') continue;
          if (Number.isFinite(timing.endTime)) pending = true;
          if (!samples.has(animation)) samples.set(animation, new Set());
          samples.get(animation).add([style.opacity, style.transform, style.translate, style.scale,
            style.rotate, style.filter, style.clipPath, style.strokeDashoffset].join('|'));
        }
        await new Promise(requestAnimationFrame);
        frames++;
      } while ((frames < 6 || pending) && performance.now() - start < 3000);
      return {
        count: samples.size, changed: [...samples.values()].some(set => set.size > 1),
        pending, values: [...values], reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      };
    }, { trigger, region, dashboard });
    assert.equal(result.reduced, reduced);
    assert.equal(result.pending, false, 'Animation did not settle after ' + trigger);
    if (reduced) assert.equal(result.count, 0, 'Motion despite reduced preference after ' + trigger);
    else assert.ok(result.changed, 'No visible animated change after ' + trigger);
    if (dashboard) assert.deepEqual(result.values, [stats.join('|')], 'Dashboard data changed during entry');
    assert.deepEqual(errors, []);
  }

  async function rapidNavigation() {
    // Keep clicking while the preceding page is still entering.
    await page.evaluate(async () => {
      for (const section of ['clients', 'topology', 'overview', 'devices', 'traffic']) {
        document.querySelector('nav [data-page="' + section + '"]').click();
        await new Promise(requestAnimationFrame);
      }
      for (const hours of [24, 1, 168, 24]) document.querySelector('main [data-hours="' + hours + '"]').click();
    });
    await page.waitForFunction(() => !document.getAnimations().some(animation =>
      animation.playState === 'running' && Number.isFinite(animation.effect?.getComputedTiming().endTime)));
    assert.equal(await page.innerText('h1'), 'Traffico');
    assert.equal(await page.getAttribute('nav [data-page=traffic]', 'aria-current'), 'page');
    assert.equal(await page.getAttribute('main [data-hours="24"]', 'aria-pressed'), 'true');
    await page.click('nav [data-page=overview]');
    assert.deepEqual(await page.locator('main [data-page] strong').evaluateAll(nodes =>
      nodes.map(el => el.textContent.replace(/\s+/g, ''))), stats);
    assert.equal(await page.getAttribute('main [data-hours="24"]', 'aria-pressed'), 'true');
    assert.equal(await page.innerText('#session-name'), 'Modalità demo');
  }

  for (const reduced of [false, true]) {
    await observe('#offline', 'main', reduced, true);
    await observe('nav [data-page=devices]', 'main', reduced);
    assert.equal(await page.locator('main [data-device]').count(), 8);
    assert.equal(await page.getAttribute('main [data-device="1"] meter', 'value'), '7');
    await observe('main [data-device="1"]', 'dialog[open]', reduced);
    assert.equal(await page.innerText('dialog[open] h2'), 'Core Switch');
    assert.match(await page.innerText('dialog dl'), /192\.168\.88\.2\b/);
    await page.keyboard.press('Escape');
    await page.waitForSelector('dialog', { state: 'hidden' });
    await rapidNavigation();
    if (!reduced) {
      // Change the OS preference at runtime without a reload or lost selection.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      assert.equal(await page.getAttribute('main [data-hours="24"]', 'aria-pressed'), 'true');
      await page.click('#demo');
      await page.click('dialog [data-logout]');
      await page.waitForSelector('#server:enabled');
    }
  }
  assert.equal(navigations, 1);
  assert.deepEqual(calls, [{ action: 'loadServer' }, { action: 'loadServer' }]);
  assert.deepEqual(errors, []);
  console.log('OK ' + browser.browserType().name() + ' · dashboard, navigation, dialog, reduced motion and data');
}

(async () => {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
    try { await check(browser, engine === chromium); }
    finally { await browser.close(); }
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
