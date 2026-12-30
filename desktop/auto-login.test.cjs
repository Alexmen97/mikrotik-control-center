'use strict';

// Each document load simulates a fresh launch. Only the fake native host
// remembers profile metadata. All requests are in memory.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright');

const url = pathToFileURL(path.join(__dirname, 'ui', 'index.html')).href;
const server = 'https://console.invalid';
const username = 'fixture-viewer';
const password = 'manual-fixture-only';
const fingerprint = '0123456789ABCDEF'.repeat(4);
const saved = { server, username, hasCredentials: true };
const enabled = { ...saved, autoLogin: true };
const pinned = { ...enabled, fingerprint };
const load = { action: 'loadServer' };
const inspect = { action: 'inspectCertificate', server };
const forgetPin = { action: 'forgetCertificate' };
const login = { action: 'login', server, username, rememberCredentials: true };
const automatic = { ...login, useSavedCredentials: true, autoLogin: true, automatic: true };
const setting = (autoLogin, certificate) => ({
  action: 'setAutoLogin', server, username, autoLogin, ...(certificate ? { certificate } : {}),
});
const resources = {
  devices: [], clients: { clients: [], total: 0 }, resources: { devices: {} },
  events: { events: [] }, backups: [], topology: { devices: [], links: [] },
};

async function check(browser, windows) {
  const page = await browser.newPage({ offline: true, viewport: { width: 960, height: 660 } });
  const calls = [], errors = [];
  let profile, scenario;
  const success = { status: 200, data: { server, user: { username, role: 'viewer', must_change_password: false } } };
  page.setDefaultTimeout(5000);
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => {
    if (msg.text().includes(password)) errors.push('Password in console');
    else if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('websocket', socket => errors.push(socket.url()));
  await page.route(/^https?:\/\//, route => { errors.push(route.request().url()); return route.abort(); });
  await page.exposeFunction('stubRequest', body => {
    calls.push(body);
    switch (body.action) {
      case 'loadServer': return { status: 200, data: profile };
      case 'setAutoLogin':
        if (scenario === 'storage') return { status: 0, error: 'storage' };
        profile = { ...profile, autoLogin: body.autoLogin };
        return { status: 200 };
      case 'forgetCredentials':
        profile = { server, fingerprint: profile.fingerprint };
        return { status: 200 };
      case 'inspectCertificate':
        return { status: 200, data: { server, expires: '2037-09-30',
          fingerprint: scenario === 'mismatch' ? 'A'.repeat(64) : fingerprint } };
      case 'forgetCertificate':
      case 'logout':
      case 'cancel': return { status: 200 };
      case 'login':
        if (scenario === 'totp') return { status: 200, data: { requires_totp: true } };
        if (scenario === 'network') return { status: 0, error: 'network' };
        if (scenario === 'denied') return { status: 401 };
        profile = { ...saved, autoLogin: body.autoLogin === true, fingerprint: body.certificate ?? null };
        return success;
      case 'verify': return body.code === '123456' ? success : { status: 401 };
      case 'read':
        if (Object.hasOwn(resources, body.resource)) return { status: 200, data: resources[body.resource] };
    }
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

  const auto = page.locator('#auto-login');
  const remember = page.locator('#remember-credentials');
  async function launch(metadata, mode = 'success') {
    profile = metadata;
    scenario = mode;
    calls.length = 0;
    await page.goto(url);
  }
  async function form(remembered, checked) {
    await page.waitForSelector('#server:enabled');
    assert.equal(await remember.isChecked(), remembered);
    assert.equal(await auto.isEnabled(), remembered);
    assert.equal(await auto.isChecked(), checked);
    assert.equal(await page.inputValue('#password'), '');
  }
  async function connected(...requests) {
    await page.waitForSelector('#window');
    assert.equal(await page.innerText('#session-name'), username);
    assert.deepEqual(calls.splice(0, requests.length), requests);
    assert.deepEqual(calls.splice(0).sort((a, b) => a.resource.localeCompare(b.resource)),
      Object.keys(resources).sort().map(resource => ({ action: 'read', resource })));
  }
  async function logout() {
    await page.click('#demo');
    await page.click('dialog [data-logout]');
    await form(true, true);
  }

  // The new option requires explicit consent and must not survive unchecking Remember.
  await launch(null);
  await form(false, false);
  assert.ok(await page.getByRole('checkbox', { name: /Accedi automaticamente all.avvio/ }).isVisible());
  await page.fill('#server', server);
  await page.fill('#username', username);
  await remember.check();
  await form(true, false);
  await auto.check();
  await remember.uncheck();
  await form(false, false);
  await remember.check();
  await auto.check();
  await page.fill('#password', password);
  assert.deepEqual(calls, [load]);
  await page.click('#submit');
  await connected(load, { ...login, password, autoLogin: true });
  await logout();
  assert.deepEqual(calls, [{ action: 'logout' }, load]);

  // The same saved profile signs in only on a new launch.
  await launch(profile);
  await connected(load, automatic);
  await logout();
  await page.click('#offline');
  await logout();
  assert.deepEqual(calls, [{ action: 'logout' }, load, load]);

  // Changing the preference is a local operation, even with a pinned certificate.
  for (const certificate of [null, fingerprint]) {
    await launch({ ...saved, fingerprint: certificate });
    await form(true, false);
    await auto.check();
    await form(true, true);
    await auto.uncheck();
    await form(true, false);
    assert.deepEqual(calls, [load, setting(true, certificate), setting(false, certificate)]);
    await launch(profile);
    await form(true, false);
    assert.deepEqual(calls, [load]);
    await page.click('#submit');
    const manual = { ...login, useSavedCredentials: true };
    if (certificate) await connected(load, inspect, { ...manual, certificate });
    else await connected(load, manual);
  }

  // A saved pin must be checked before login. TOTP is still interactive.
  const pinnedLogin = { ...automatic, certificate: fingerprint };
  await launch(pinned, 'totp');
  await page.waitForSelector('#otp:enabled');
  assert.deepEqual(calls, [load, inspect, pinnedLogin]);
  assert.equal(await page.isVisible('#window'), false);
  await page.click('#back');
  await form(true, true);
  assert.deepEqual(calls.slice(3), [{ action: 'cancel' }, load]);
  await launch(pinned, 'totp');
  await page.waitForSelector('#otp:enabled');
  await page.fill('#otp', '123456');
  await page.click('#submit');
  await connected(load, inspect, pinnedLogin, { action: 'verify', code: '123456' });

  for (const failure of ['network', 'denied', 'mismatch']) {
    await launch(failure === 'mismatch' ? pinned : enabled, failure);
    await page.waitForSelector('#login-error');
    await page.waitForSelector('#server:enabled');
    assert.equal(await page.isVisible('#window'), false);
    const expected = failure === 'mismatch' ? [load, inspect, forgetPin] : [load, automatic];
    if (failure === 'denied') expected.push(setting(false));
    assert.deepEqual(calls, expected, 'No retries or fallback after ' + failure);
    if (failure === 'denied') {
      await form(true, false);
      await launch(profile);
      await form(true, false);
      assert.deepEqual(calls, [load], 'Do not retry rejected credentials on the next launch');
    }
    if (failure === 'network') {
      await form(true, true);
      scenario = 'success';
      await page.click('#submit');
      await connected(...expected, { ...login, useSavedCredentials: true, autoLogin: true });
    }
  }

  await launch(saved, 'storage');
  await page.click('#auto-login');
  await page.waitForSelector('#login-error');
  await form(true, false);
  assert.deepEqual(calls, [load, setting(true)]);

  for (const field of ['username', 'server', 'local-cert', 'remember-credentials']) {
    await launch({ ...pinned, autoLogin: false });
    await form(true, false);
    await auto.check();
    await form(true, true);
    if (field === 'username') await page.fill('#username', 'different-viewer');
    else if (field === 'server') await page.fill('#server', server + ':8443');
    else await page.uncheck('#' + field);
    await form(false, false);
    const expected = [load, setting(true, fingerprint)];
    if (field === 'local-cert' || field === 'server') expected.push(forgetPin);
    if (field === 'remember-credentials') expected.push({ action: 'forgetCredentials' });
    assert.deepEqual(calls, expected);
  }

  for (const invalid of [{ username: '' }, { server: 'http://console.invalid' },
    { fingerprint: 'bad' }, { hasCredentials: false }, { autoLogin: 'true' }]) {
    await launch({ ...enabled, ...invalid });
    await page.waitForSelector('#server:enabled');
    assert.equal(await auto.isChecked(), false);
    assert.deepEqual(calls, [load]);
  }
  assert.deepEqual(errors, []);
  console.log(`OK ${browser.browserType().name()} · simulated automatic login`);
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
