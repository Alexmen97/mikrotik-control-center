'use strict';

// Only the page's media query is emulated. The host theme and local profile
// are simulated in memory, without changing any OS preferences.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright');

const url = pathToFileURL(path.join(__dirname, 'ui', 'index.html')).href;
const modes = ['system', 'light', 'dark'];

async function check(browser, windows) {
  const page = await browser.newPage({ offline: true, viewport: { width: 960, height: 660 } });
  const calls = [], expected = [], errors = [];
  let saved = 'system', injection, launches = 0, navigations = 0, saveFails = false;
  page.setDefaultTimeout(5000);
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations++; });
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('websocket', socket => errors.push(socket.url()));
  await page.route(/^https?:\/\//, route => { errors.push(route.request().url()); return route.abort(); });
  await page.exposeFunction('stubRequest', body => {
    calls.push(body);
    if (body.action === 'setTheme' && modes.includes(body.theme)) {
      if (saveFails) return { status: 0, error: 'storage' };
      saved = body.theme;
    } else if (body.action !== 'loadServer') {
      errors.push('Unexpected request: ' + body.action);
      return { status: 400 };
    }
    return { status: 200, data: null };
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

  const buttons = page.locator('main button[data-theme-choice]');
  async function verify(mode, os, settings = true) {
    const resolved = mode === 'system' ? os : mode;
    await page.waitForFunction(theme => document.documentElement.dataset.theme === theme, resolved);
    const state = await page.evaluate(() => {
      const root = document.documentElement;
      return {
        mode: root.dataset.themeMode, scheme: getComputedStyle(root).colorScheme,
        dark: matchMedia('(prefers-color-scheme: dark)').matches,
      };
    });
    assert.deepEqual(state, { mode, scheme: resolved, dark: os === 'dark' });
    assert.equal(navigations, launches, 'A theme change reloaded the page');
    assert.deepEqual(calls, expected, 'Only local launch and explicit preference updates are allowed');
    assert.deepEqual(errors, []);
    if (settings) {
      const pressed = await buttons.evaluateAll(items => Object.fromEntries(items.map(button =>
        [button.dataset.themeChoice, button.getAttribute('aria-pressed')])));
      assert.deepEqual(pressed, Object.fromEntries(modes.map(value => [value, String(mode === value)])));
    }
  }
  async function launch(mode, os) {
    assert.equal(saved, mode);
    // Replace the value supplied at document start, as a native host would.
    await injection?.dispose();
    injection = await page.addInitScript(choice => { window.__mccTheme = choice; }, saved);
    expected.push({ action: 'loadServer' });
    if (++launches === 1) await page.goto(url);
    else await page.reload();
    await page.waitForSelector('#server:enabled');
    await verify(mode, os, false);
  }
  async function systemChange(os, mode, settings = true) {
    await page.emulateMedia({ colorScheme: os });
    // Wait for media change listeners even when a manual override should stay unchanged.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await verify(mode, os, settings);
  }
  async function settings(mode, os) {
    await page.click('#offline');
    await page.click('#sidebar [data-page=settings]');
    await page.waitForSelector('main [data-theme-choice=system]');
    assert.equal(await page.innerText('main [data-theme-choice=system]'), 'Sistema');
    await verify(mode, os);
  }
  async function choose(theme, os) {
    expected.push({ action: 'setTheme', theme });
    await page.click(`main button[data-theme-choice="${theme}"]`);
    await verify(theme, os);
  }
  async function compact(width, height) {
    await page.setViewportSize({ width, height });
    const overflow = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.querySelectorAll('html, main, .preferences, .preferences .segments, main button[data-theme-choice]')]
        .filter(el => el.scrollWidth > el.clientWidth + 1)
        .map(el => el.dataset.themeChoice || el.className || el.tagName);
    });
    assert.deepEqual(overflow, [], `Theme controls overflow at ${width}×${height}`);
  }

  await page.emulateMedia({ colorScheme: 'dark' });
  await launch('system', 'dark');
  await page.fill('#username', 'demo-viewer');
  const loginColor = () => page.locator('.credentials').evaluate(el => getComputedStyle(el).backgroundColor);
  const dark = await loginColor();
  await systemChange('light', 'system', false);
  const light = await loginColor();
  assert.notEqual(light, dark);
  assert.equal(await page.inputValue('#username'), 'demo-viewer');
  await settings('system', 'light');
  await compact(960, 660);
  await systemChange('dark', 'system');
  await choose('light', 'dark');
  await systemChange('light', 'light');
  await systemChange('dark', 'light');

  await launch('light', 'dark');
  assert.equal(await loginColor(), light);
  await settings('light', 'dark');
  await compact(720, 700);
  await choose('dark', 'dark');
  await systemChange('light', 'dark');

  await launch('dark', 'light');
  assert.equal(await loginColor(), dark);
  await settings('dark', 'light');
  await compact(390, 844);
  await choose('system', 'light');
  await systemChange('dark', 'system');
  await launch('system', 'dark');
  await systemChange('light', 'system', false);

  // A failed native save still changes this document, but only until relaunch.
  await settings('system', 'light');
  saveFails = true;
  await choose('dark', 'light');
  await page.waitForSelector('#theme-warning');
  await launch('system', 'light');
  console.log(`OK ${browser.browserType().name()} · system, light and dark themes`);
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
