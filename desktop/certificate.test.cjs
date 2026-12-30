'use strict';

// Only the desktop UI and its messages are under test. No TLS connection is made.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright');

const url = pathToFileURL(path.join(__dirname, 'ui', 'index.html')).href;
const server = 'https://console.invalid';
const fingerprint = '0123456789ABCDEF'.repeat(4);
const load = { action: 'loadServer' };
const erase = { action: 'forgetServer' };
const inspect = { action: 'inspectCertificate', server };
const forget = { action: 'forgetCertificate' };
const login = { action: 'login', server, username: 'test-viewer', password: 'fixture-only' };

async function check(browser, windows) {
  const page = await browser.newPage({ offline: true, viewport: { width: 960, height: 660 } });
  const errors = [];
  // Only the simulated native profile survives document reloads.
  let profile = null;
  page.setDefaultTimeout(5000);
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('websocket', socket => errors.push(socket.url()));
  await page.route(/^https?:\/\//, route => { errors.push(route.request().url()); return route.abort(); });
  await page.exposeFunction('savedProfile', action => {
    if (action === 'forgetServer') profile = null;
    return profile;
  });
  await page.addInitScript(({ windows, fingerprint }) => {
    const calls = window.bridgeCalls = [];
    async function reply(request) {
      calls.push(request);
      switch (request.action) {
        case 'loadServer': return { status: 200, data: await window.savedProfile(request.action) };
        case 'forgetServer':
          await window.savedProfile(request.action);
          return { status: 200 };
        case 'inspectCertificate':
          if (window.rejectInspection) return { status: 0, error: 'invalid_certificate' };
          return { status: 200, data: { server: request.server,
            fingerprint: window.changedPin ? 'A'.repeat(64) : fingerprint, expires: '2037-09-30' } };
        case 'forgetCertificate': return { status: 200 };
        case 'cancel': return { status: 200 };
        case 'login':
          if (!request.certificate) return { status: 0, error: 'tls' };
          if (window.changed) return { status: 0, error: 'certificate_changed' };
          return { status: 200, data: { requires_totp: true } };
        default: throw new Error('Unexpected bridge action ' + request.action);
      }
    }
    if (windows) {
      let receive;
      window.chrome ||= {};
      window.chrome.webview = {
        addEventListener(type, cb) { if (type === 'message') receive = cb; },
        async postMessage({ id, ...request }) {
          receive({ data: { id, response: await reply(request) } });
        },
      };
    } else {
      window.webkit = { messageHandlers: { mcc: { postMessage: reply } } };
    }
  }, { windows, fingerprint });

  const calls = async () => {
    const [first, ...rest] = await page.evaluate(() => window.bridgeCalls);
    assert.deepEqual(first, load);
    return rest;
  };
  const checkbox = page.locator('#local-cert');
  const info = page.locator('#cert-info');
  const confirm = page.locator('#submit').filter({ hasText: /Fidati e accedi/i });
  async function checkFingerprint() {
    await info.waitFor();
    const displayed = (await info.innerText()).toUpperCase().replace(/[^A-F0-9]/g, '');
    assert.ok(displayed.includes(fingerprint), 'Full fingerprint must be visible before login');
    assert.ok(await info.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Fingerprint overflows');
  }
  async function open() {
    await page.goto(url);
    await page.waitForSelector('#server:enabled');
    if (profile) await page.waitForSelector('#forget-server');
    assert.equal(await page.inputValue('#server'), profile?.server ?? '');
    assert.equal(await page.isVisible('#forget-server'), !!profile);
    assert.equal(await checkbox.isChecked(), !!profile?.fingerprint);
    assert.equal(await info.isVisible(), !!profile?.fingerprint);
    if (profile?.fingerprint) await checkFingerprint();
    assert.equal(await page.innerText('#submit'), 'Accedi');
    assert.equal(await page.inputValue('#password'), '');
    assert.deepEqual(await calls(), [], 'Restoring a profile must not contact the server');
  }
  async function credentials() {
    await page.fill('#username', login.username);
    await page.fill('#password', login.password);
  }
  async function start() {
    await open();
    if (!profile) await page.fill('#server', server);
    await credentials();
    assert.deepEqual(await calls(), []);
  }
  async function review() {
    await checkbox.click();
    await confirm.waitFor();
    await checkFingerprint();
    assert.deepEqual(await calls(), [inspect], 'Inspection must not include credentials or trigger login');
  }
  async function reset() {
    assert.equal(await checkbox.isChecked(), false);
    assert.equal(await info.isVisible(), false);
    assert.equal(await confirm.isVisible(), false);
    assert.deepEqual(await calls(), [inspect, forget]);
  }

  // An ordinary login cannot silently enable certificate trust after a TLS failure.
  await start();
  await page.click('#submit');
  await page.waitForSelector('#login-error');
  assert.deepEqual(await calls(), [login]);
  assert.equal(await checkbox.isChecked(), false);

  await start();
  await review();
  await checkbox.uncheck();
  await reset();

  // A different port is a different origin, even on the same host.
  await start();
  await review();
  const other = server + ':8443';
  await page.fill('#server', other);
  await reset();
  await page.fill('#password', login.password);
  await page.click('#submit');
  await page.waitForSelector('#login-error');
  assert.deepEqual(await calls(), [inspect, forget, { ...login, server: other }]);

  await start();
  await page.evaluate(() => { window.rejectInspection = true; });
  await checkbox.click();
  await page.waitForSelector('#login-error');
  assert.equal(await confirm.isVisible(), false);
  assert.deepEqual(await calls(), [inspect]);

  for (const changed of [true, false]) {
    await start();
    await review();
    await page.evaluate(value => { window.changed = value; }, changed);
    await confirm.click();
    await page.waitForSelector(changed ? '#login-error' : '#otp');
    const messages = await calls();
    assert.deepEqual(messages.slice(0, 2), [inspect, { ...login, certificate: fingerprint }]);
    for (const message of messages.slice(2)) assert.deepEqual(message, forget);
    if (changed) {
      assert.equal(await confirm.isVisible(), false);
      assert.equal(await page.isVisible('#window'), false);
    }
  }

  // Both representations of an ordinary HTTPS profile keep system trust checks.
  for (const ordinary of [{ server }, { server, fingerprint: null }]) {
    profile = ordinary;
    await start();
    await page.click('#submit');
    await page.waitForSelector('#login-error');
    assert.deepEqual(await calls(), [login]);
    assert.equal(await checkbox.isChecked(), false);
  }

  // Re-check the saved fingerprint without credentials, then send it with the login.
  profile = { server, fingerprint };
  await start();
  await page.click('#submit');
  await page.waitForSelector('#otp');
  const pinnedLogin = { ...login, certificate: fingerprint };
  assert.deepEqual(await calls(), [inspect, pinnedLogin]);
  await page.click('#back');
  await checkFingerprint();
  assert.equal(await page.innerText('#submit'), 'Accedi');
  assert.equal(await page.inputValue('#password'), '');
  assert.deepEqual(await calls(), [inspect, pinnedLogin, { action: 'cancel' }, load]);

  // A mismatch or failed inspection must not send a login or replace the saved pin.
  for (const fault of ['changedPin', 'rejectInspection']) {
    await start();
    await page.evaluate(key => { window[key] = true; }, fault);
    await page.click('#submit');
    await page.waitForSelector('#login-error');
    assert.deepEqual(await calls(), [inspect, forget]);
    await checkFingerprint();
    assert.equal(await page.inputValue('#password'), '');
    assert.equal(await page.isVisible('#window'), false);
    assert.equal(await confirm.isVisible(), false);
    assert.deepEqual(profile, { server, fingerprint });
  }

  // The host can still reject a rotation after inspection but before authentication.
  await start();
  await page.evaluate(() => { window.changed = true; });
  await page.click('#submit');
  await page.waitForSelector('#login-error');
  await checkFingerprint();
  assert.deepEqual(await calls(), [inspect, pinnedLogin, forget, load]);

  await start();
  await page.fill('#server', other);
  assert.equal(await checkbox.isChecked(), false);
  assert.equal(await info.isVisible(), false);
  assert.equal(await page.inputValue('#password'), '');
  await credentials();
  await page.click('#submit');
  await page.waitForSelector('#login-error');
  assert.deepEqual(await calls(), [forget, { ...login, server: other }]);

  await start();
  await page.click('#forget-server');
  await page.waitForFunction(() => document.querySelector('#server').value === '');
  assert.equal(profile, null);
  assert.equal(await checkbox.isChecked(), false);
  assert.equal(await info.isVisible(), false);
  assert.equal(await page.inputValue('#password'), '');
  assert.equal(await page.isVisible('#forget-server'), false);
  assert.deepEqual(await calls(), [forget, erase]);
  await open();
  assert.deepEqual(errors, []);
  console.log(`OK ${browser.browserType().name()} · simulated certificate review`);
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
