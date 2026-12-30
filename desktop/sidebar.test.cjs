'use strict';

// Use the local demo with an isolated browser context. Real pointer and Tab
// events should animate the artwork, without moving the label or changing pages.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright');

const url = pathToFileURL(path.join(__dirname, 'ui', 'index.html')).href;
const ids = ['overview', 'topology', 'traffic', 'events', 'devices', 'clients', 'wifi', 'backups', 'settings', 'demo'];

function labelBox(button) {
  const label = button.querySelector('#session-name') ||
    [...button.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
  const range = document.createRange();
  range.selectNodeContents(label);
  const { x, y, width, height } = range.getBoundingClientRect();
  return [label.textContent, x, y, width, height];
}

function inspect(button) {
  const icon = button.querySelector('.icon');
  const all = button.getAnimations({ subtree: true });
  // Exclude the whole-icon zoom and button background transitions. Measure two
  // phases of the actual SVG parts, independent of the test host's frame rate.
  const parts = all.filter(a => a.effect.target !== icon && icon.contains(a.effect.target));
  function sample(phase) {
    for (const a of parts) {
      a.pause();
      const { delay, duration } = a.effect.getTiming();
      a.currentTime = delay + duration * phase;
    }
    return parts.map(a => {
      const s = getComputedStyle(a.effect.target);
      return [s.transform, s.opacity, s.strokeWidth, s.strokeDashoffset, s.fillOpacity];
    });
  }
  const start = sample(0);
  const middle = sample(.42);
  const finite = parts.every(a => a.effect.getTiming().iterations === 1);
  return { count: all.length, start, middle, finite };
}

async function check(browser) {
  const page = await browser.newPage({ offline: true, viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.route(/^https?:\/\//, route => { errors.push(route.request().url()); return route.abort(); });
  await page.goto(url);
  await page.waitForSelector('#sidebar [aria-current=page]');
  await page.evaluate(() => document.fonts.ready);
  const item = id => page.locator(id === 'demo' ? '#demo' : '#sidebar [data-page="' + id + '"]');

  for (const reduced of [false, true]) {
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
    for (const keyboard of [false, true]) {
      await page.mouse.move(1100, 40);
      await page.locator('#sidebar .sidebar-toggle').focus();
      const gestures = new Set();
      for (const id of ids) {
        const button = item(id);
        const before = await button.evaluate(labelBox);
        if (keyboard) await page.keyboard.press('Tab');
        else await button.hover();
        const state = keyboard ? ':focus-visible' : ':hover';
        assert.ok(await button.evaluate((b, s) => b.matches(s), state), id + ' ' + state);
        const result = await button.evaluate(inspect);
        assert.deepEqual(await button.evaluate(labelBox), before, id + ' label moved');
        if (reduced) {
          assert.equal(result.count, 0, id + ' ignored reduced motion');
        } else {
          assert.ok(result.finite, id + ' repeated indefinitely');
          assert.notDeepEqual(result.middle, result.start, id + ' SVG did not animate');
          gestures.add(JSON.stringify(result.middle));
        }
      }
      if (!reduced) assert.equal(gestures.size, ids.length, 'Duplicate icon gestures');
    }
    assert.equal(await item('overview').getAttribute('aria-current'), 'page');
    assert.equal(await item('events').locator('.count').innerText(), '2');
  }

  // Rebuild the navigation, re-enter the newly selected item and stop it mid-flight.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await item('wifi').click();
  await page.mouse.move(1100, 40);
  await item('wifi').hover();
  assert.equal(await item('wifi').getAttribute('aria-current'), 'page');
  const active = await item('wifi').evaluate(inspect);
  assert.notDeepEqual(active.middle, active.start);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal((await item('wifi').evaluate(inspect)).count, 0);
  assert.deepEqual(errors, []);
  console.log('OK ' + browser.browserType().name() + ' · 10 sidebar icons, hover, keyboard, active page and reduced motion');
}

(async () => {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
    try { await check(browser); }
    finally { await browser.close(); }
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
