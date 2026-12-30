'use strict';

// Run with Playwright available on NODE_PATH. Optionally pass a standalone HTML file.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright');

const url = pathToFileURL(process.argv[2] || path.join(__dirname, 'ui', 'index.html')).href;
const sections = {
  overview: 'Panoramica', topology: 'Topologia', traffic: 'Traffico',
  events: 'Eventi', devices: 'Dispositivi', clients: 'Client',
  wifi: 'Wi-Fi', backups: 'Backup', settings: 'Impostazioni',
};

async function check(browser, native) {
  const viewport = native ? { width: 960, height: 660 } : { width: 1440, height: 900 };
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('websocket', socket => errors.push(socket.url()));
  await page.route(/^https?:\/\//, route => {
    errors.push(route.request().url());
    return route.abort();
  });
  await page.goto(url);
  if (native) await page.evaluate(() => document.documentElement.classList.add('native'));
  await page.evaluate(async () => { await document.fonts.ready; });
  assert.deepEqual(errors, []);
  assert.equal(await page.locator('.lights').isVisible(), !native);
  assert.equal(await page.evaluate(() => [...document.fonts].some(font => font.status === 'loaded')), true);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#window use')]
    .filter(el => el.ownerSVGElement.getClientRects().length && !el.getBBox().width)
    .map(el => el.getAttribute('href'))), []);
  if (!native) {
    await page.click('[data-window=minimize]');
    await page.click('#restore');
    await page.click('[data-window=zoom]');
    await page.click('[data-window=zoom]');
  }

  await page.click('#sidebar .sidebar-toggle');
  await page.click('header .sidebar-toggle');
  await page.keyboard.press('Control+k');
  assert.equal(await page.evaluate(() => document.activeElement.type), 'search');
  await page.fill('input[type=search]', 'Gateway');
  await page.locator('#results button').filter({ hasText: 'Gateway' }).first().click();
  await page.locator('dialog[open]').filter({ hasText: 'Gateway' }).waitFor();
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog', { state: 'hidden' });

  for (const [id, label] of Object.entries(sections)) {
    const item = page.locator(`#sidebar [data-page="${id}"]`);
    await item.click();
    assert.equal(await page.textContent('h1'), label);
    assert.equal(await item.getAttribute('aria-current'), 'page');
    assert.ok((await page.innerText('main')).trim(), label);
    const overflow = await page.evaluate(() =>
      [document.documentElement, document.querySelector('main')].some(el => el.scrollWidth > el.clientWidth + 1));
    assert.ok(!overflow, `Horizontal overflow in ${label} at ${viewport.width}px`);
    if (id === 'topology') assert.equal(await page.locator('.node').count(), 8);
    if (id === 'traffic') {
      const line = page.locator('.plot .down path').last();
      const before = await line.getAttribute('d');
      assert.equal(await page.getAttribute('[data-hours="1"]', 'aria-pressed'), 'true');
      await page.click('[data-hours="24"]');
      assert.equal(await page.getAttribute('[data-hours="24"]', 'aria-pressed'), 'true');
      assert.notEqual(await line.getAttribute('d'), before);
      await page.click('[data-hours="168"]');
      await page.hover('.plot');
      await page.waitForSelector('.probe:not([hidden])');
      const previous = await page.innerText('.rates');
      await page.click('#refresh');
      assert.notEqual(await page.innerText('.rates'), previous);
    }
    if (id === 'events') {
      await page.click('#read-all');
      assert.equal(await page.locator('#alerts.unread').count(), 0);
    }
    if (id === 'devices') {
      const rows = page.locator('main .row[data-device]');
      assert.ok(await rows.count() > 1);
      await rows.filter({ hasText: 'Core Switch' }).click();
      await page.locator('dialog[open]').filter({ hasText: 'Core Switch' }).waitFor();
      await page.keyboard.press('Escape');
      await page.waitForSelector('dialog', { state: 'hidden' });
    }
    if (id === 'clients' || id === 'wifi') {
      assert.equal(await page.locator('main [data-client]').count(), id === 'wifi' ? 32 : 48);
      await page.locator('main [data-client]').first().click();
      await page.click('dialog [data-device]');
      await page.waitForSelector('dialog[open] [data-page="topology"]');
      await page.click('dialog .close');
    }
    if (id === 'settings') {
      await page.click('[data-theme-choice=dark]');
      assert.equal(await page.getAttribute('html', 'data-theme'), 'dark');
    }
    assert.deepEqual(errors, [], label);
  }
  await page.close();
  console.log(`OK ${browser.browserType().name()} ${viewport.width}×${viewport.height}${native ? ' (native CSS)' : ''}`);
}

(async () => {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
    try {
      await check(browser, false);
      await check(browser, true);
    } finally {
      await browser.close();
    }
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
