'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright');

const url = pathToFileURL(path.join(__dirname, 'ui', 'index.html')).href;

// Sample from the same task as the navigation or scroll. Check the actual
// buttons rather than a particular class, keyframe name or column.
async function observe(page, action, animate, minimum) {
  const report = await page.evaluate(async action => {
    const main = document.querySelector('main');
    if (action === 'bottom') main.scrollTop = main.scrollHeight;
    else if (action === 'top') main.scrollTop = 0;
    else document.querySelector('nav [data-page=' + action + ']').click();
    const rows = [...main.querySelectorAll('.list .row')];
    const bounds = main.getBoundingClientRect();
    const visible = rows.filter(row => {
      const rect = row.getBoundingClientRect();
      return rect.top >= bounds.top && rect.bottom <= bounds.bottom && rect.height;
    });
    const opacity = () => visible.map(row => Number(getComputedStyle(row).opacity));
    const first = opacity(), timings = new Map();
    let active = 0, frames = 0, nested = false;
    const start = performance.now();
    do {
      await new Promise(requestAnimationFrame);
      frames++;
      for (const animation of main.getAnimations({ subtree: true })) {
        const row = animation.effect.target;
        if (!(row instanceof Element) || !row.closest('.row') || !animation.animationName) continue;
        if (!row.matches('.row')) nested = true;
        if (timings.has(row)) continue;
        const { duration, delay } = animation.effect.getTiming();
        // Even a long compositor hitch can skip every intermediate frame.
        // Sample each entrance at a known point, then let it run to the end.
        animation.currentTime = delay + duration / 3;
        const style = getComputedStyle(row);
        timings.set(row, { duration, delay, opacity: Number(style.opacity), transform: style.transform });
      }
      active = visible.some(row => getComputedStyle(row).opacity !== '1' || getComputedStyle(row).transform !== 'none');
    } while ((frames < 6 || active) && performance.now() - start < 3000);
    return {
      first, active, nested, count: timings.size,
      timings: visible.map(row => timings.get(row)),
    };
  }, action);
  assert.ok(report.first.length >= minimum, action + ': too few fully visible rows');
  assert.equal(report.active, false, action + ': rows did not settle');
  assert.equal(report.nested, false, action + ': a single column animated separately');
  if (!animate) {
    assert.ok(report.first.every(value => value === 1), action + ': unexpected initial fade');
    assert.equal(report.count, 0, action + ': unexpected animation');
    return;
  }
  assert.ok(report.first.every(value => value < 1), action + ': flash before entry');
  assert.ok(report.count <= report.first.length + 2, action + ': offscreen animations');
  for (const [i, t] of report.timings.entries()) {
    assert.ok(t && t.duration > 0 && t.duration <= 300 && t.delay >= 0 && t.delay <= 300, action + ': timing');
    assert.ok(t.opacity > report.first[i] && t.opacity < 1 && t.transform !== 'none', action + ': no row movement');
    if (i) assert.ok(t.delay > report.timings[i - 1].delay, action + ': missing stagger at row ' + i);
  }
}

async function check(browser) {
  const page = await browser.newPage({
    offline: true, reducedMotion: 'no-preference', viewport: { width: 1278, height: 820 },
  });
  const errors = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('websocket', socket => errors.push(socket.url()));
  await page.route(/^https?:\/\//, route => { errors.push(route.request().url()); return route.abort(); });
  await page.goto(url);
  await page.evaluate(async () => {
    document.documentElement.classList.add('native');
    await document.fonts.ready;
  });
  await observe(page, 'devices', true, 8);
  await observe(page, 'clients', true, 10);
  await observe(page, 'bottom', true, 10);
  await observe(page, 'top', false, 10);
  await observe(page, 'overview', false, 3);

  // Extend only this page's in-memory demo and cover a large desktop display.
  await page.setViewportSize({ width: 2560, height: 1600 });
  await page.evaluate(() => {
    for (const rows of [site.devices, site.clients]) {
      while (rows.length < 500) rows.push({ ...rows[0], id: rows.length, name: 'Test ' + rows.length });
    }
  });
  for (const section of ['devices', 'clients']) {
    await observe(page, section, true, 25);
    await observe(page, 'bottom', true, 25);
    await observe(page, 'top', false, 25);
  }
  // The last visible row accepts a click before its delayed entrance begins.
  assert.ok(await page.evaluate(() => {
    document.querySelector('nav [data-page=devices]').click();
    document.querySelector('main [data-device="20"]').click();
    return document.querySelector('dialog[open] h2')?.textContent === 'Test 20';
  }));
  await page.keyboard.press('Escape');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => [...document.querySelectorAll('main .row')].every(row =>
    getComputedStyle(row).opacity === '1' && getComputedStyle(row).transform === 'none'));
  await observe(page, 'bottom', false, 25);
  await observe(page, 'clients', false, 25);
  await observe(page, 'bottom', false, 25);
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
    try { await check(browser); console.log(engine.name() + ' list motion OK'); }
    finally { await browser.close(); }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
