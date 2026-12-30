'use strict';

// Synthetic credentials and native bridges only. The profile returned to the
// page contains metadata, never a password or a token.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright');

const url = pathToFileURL(path.join(__dirname, 'ui', 'index.html')).href;
const server = 'https://console.invalid';
const username = 'fixture-viewer';
const password = 'fixture-password-73';
const fingerprint = '0123456789ABCDEF'.repeat(4);
const load = { action: 'loadServer' };
const inspect = { action: 'inspectCertificate', server };
const forgetPin = { action: 'forgetCertificate' };
const login = { action: 'login', server, username };
const savedLogin = { ...login, rememberCredentials: true, useSavedCredentials: true };
const resources = {
  devices: [], clients: { clients: [], total: 0 }, resources: { devices: {} },
  events: { events: [] }, backups: [], topology: { devices: [], links: [] },
};

async function check(browser, windows) {
  const page = await browser.newPage({ offline: true, viewport: { width: 960, height: 660 } });
  const calls = [], errors = [];
  let profile = null, pending = null, changedPin = false, credentialFailure = null;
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
      case 'inspectCertificate':
        return { status: 200, data: { server, fingerprint: changedPin ? 'A'.repeat(64) : fingerprint, expires: '2037-09-30' } };
      case 'forgetCertificate': return { status: 200 };
      case 'forgetCredentials':
        profile = { server: profile.server, fingerprint: profile.fingerprint };
        return { status: 200 };
      case 'forgetServer':
        profile = null;
        return { status: 200 };
      case 'login':
        if (body.useSavedCredentials && credentialFailure) return credentialFailure;
        pending = { server: body.server, fingerprint: body.certificate ?? null };
        if (body.rememberCredentials) Object.assign(pending, { username: body.username, hasCredentials: true });
        return { status: 200, data: { requires_totp: true } };
      case 'cancel':
        pending = null;
        return { status: 200 };
      case 'verify':
        if (!pending || body.code !== '123456') return { status: 401 };
        profile = pending;
        pending = null;
        return { status: 200, data: { server, user: { username, role: 'viewer', must_change_password: false } } };
      case 'logout': return { status: 200 };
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

  const remember = page.locator('#remember-credentials');
  const field = page.locator('#password');
  async function noPassword() {
    assert.equal(await field.inputValue(), '');
    const leaked = await page.evaluate(marker => {
      const dom = document.documentElement.outerHTML;
      if (dom.includes(marker) || location.href.includes(marker)) return true;
      try { return JSON.stringify([localStorage, sessionStorage]).includes(marker); }
      catch (err) { if (err.name !== 'SecurityError') throw err; return false; }
    }, password);
    assert.equal(leaked, false, 'Password leaked into markup, URL or browser storage');
  }
  async function welcome(address = profile?.server ?? '') {
    await page.waitForSelector('#server:enabled');
    assert.equal(await page.inputValue('#server'), address);
    assert.equal(await page.isChecked('#local-cert'), !!profile?.fingerprint);
    assert.equal(await remember.isChecked(), !!profile?.hasCredentials);
    if (profile?.hasCredentials) {
      assert.equal(await page.inputValue('#username'), profile.username);
      assert.equal(await field.getAttribute('placeholder'), 'Password salvata');
      assert.equal(await page.innerText('#reveal'), 'Cambia');
    } else {
      assert.notEqual(await field.getAttribute('placeholder'), 'Password salvata');
    }
    await noPassword();
  }
  async function open() {
    calls.length = 0;
    await page.goto(url);
    await welcome();
    assert.deepEqual(calls, [load], 'Opening the app must only read local metadata');
  }
  async function challenge() {
    await page.click('#submit');
    await page.waitForSelector('#otp:enabled');
    await noPassword();
  }

  await open();
  assert.ok(await page.getByRole('checkbox', { name: 'Ricorda nome utente e password' }).isVisible());
  await page.fill('#server', server);
  await page.fill('#username', username);
  await field.fill(password);
  await challenge();
  assert.deepEqual(calls, [load, { ...login, password }]);
  await page.click('#back');
  await welcome(server);
  assert.deepEqual(calls.slice(2), [{ action: 'cancel' }, load]);

  // Opting in is part of the manual login, never a separate save request.
  calls.length = 0;
  await remember.check();
  await field.fill(password);
  await challenge();
  assert.deepEqual(calls, [{ ...login, password, rememberCredentials: true }]);
  assert.equal(profile, null);
  await page.fill('#otp', '123456');
  await page.click('#submit');
  await page.waitForSelector('#window');
  assert.deepEqual(calls[1], { action: 'verify', code: '123456' });
  assert.deepEqual(calls.slice(2).sort((a, b) => a.resource.localeCompare(b.resource)),
    Object.keys(resources).sort().map(resource => ({ action: 'read', resource })));
  await noPassword();
  await page.click('#demo');
  await page.click('dialog [data-logout]');
  await welcome();
  assert.deepEqual(calls.slice(-2), [{ action: 'logout' }, load]);

  // Returning from TOTP must restore the same account without sending a password.
  await open();
  await challenge();
  await page.fill('#otp', '000000');
  await page.click('#submit');
  await page.waitForSelector('#login-error');
  await page.click('#back');
  await welcome();
  assert.deepEqual(calls, [load, savedLogin, { action: 'verify', code: '000000' }, { action: 'cancel' }, load]);

  // Neither a missing native secret nor a rejected login may trigger an automatic retry.
  for (const failure of [{ status: 0, error: 'credentials_unavailable' }, { status: 401 }]) {
    credentialFailure = failure;
    await open();
    await page.click('#submit');
    await page.waitForSelector('#login-error');
    assert.deepEqual(calls, [load, savedLogin]);
    assert.equal(await page.innerText('#reveal'), 'Mostra');
    await noPassword();
    await field.fill(password + '-retry');
    await challenge();
    assert.deepEqual(calls.at(-1), { ...login, password: password + '-retry', rememberCredentials: true });
    await page.click('#back');
    await welcome();
  }
  credentialFailure = null;

  // An ordinary HTTPS profile cannot supply a password to a newly inspected certificate.
  await open();
  await page.check('#local-cert');
  await page.waitForSelector('#cert-info');
  assert.equal(await remember.isChecked(), false);
  await page.click('#submit');
  await page.waitForSelector('#login-error');
  assert.deepEqual(calls, [load, inspect]);

  const pinned = { server, username, hasCredentials: true, fingerprint };
  profile = pinned;
  await open();
  await page.click('#offline');
  await page.click('#demo');
  await page.click('dialog [data-logout]');
  await welcome();
  assert.deepEqual(calls, [load, forgetPin, load]);

  await open();
  await challenge();
  assert.deepEqual(calls, [load, inspect, { ...savedLogin, certificate: fingerprint }]);
  await page.click('#back');
  await welcome();
  changedPin = true;
  await page.click('#submit');
  await page.waitForSelector('#login-error');
  assert.deepEqual(calls.slice(3), [{ action: 'cancel' }, load, inspect, forgetPin]);
  assert.deepEqual(profile, pinned);
  changedPin = false;

  await open();
  await page.click('#reveal');
  assert.equal(await field.getAttribute('type'), 'password');
  await noPassword();
  await remember.check();
  await field.fill(password + '-new');
  await challenge();
  assert.deepEqual(calls, [load, inspect, {
    ...login, password: password + '-new', rememberCredentials: true, certificate: fingerprint,
  }]);
  await page.click('#back');
  await welcome();

  // Editing any component of the saved identity must require manual credentials.
  for (const change of ['server', 'username', 'local-cert']) {
    await open();
    if (change === 'local-cert') await page.uncheck('#local-cert');
    else await page.fill('#' + change, change === 'server' ? server + ':8443' : 'different-viewer');
    assert.equal(await remember.isChecked(), false);
    assert.notEqual(await field.getAttribute('placeholder'), 'Password salvata');
    await page.click('#submit');
    await page.waitForSelector('#login-error');
    assert.deepEqual(calls, change === 'username' ? [load] : [load, forgetPin]);
    await noPassword();
  }

  await open();
  await remember.uncheck();
  await page.waitForSelector('#server:enabled');
  assert.deepEqual(calls, [load, { action: 'forgetCredentials' }]);
  assert.deepEqual(profile, { server, fingerprint });
  await welcome();
  await open();
  assert.equal(await page.inputValue('#username'), '');

  profile = pinned;
  await open();
  await page.click('#forget-server');
  await page.waitForSelector('#server:enabled');
  assert.deepEqual(calls, [load, forgetPin, { action: 'forgetServer' }]);
  assert.equal(profile, null);
  await welcome();
  assert.equal(await page.inputValue('#username'), '');
  await open();
  assert.deepEqual(errors, []);
  console.log(`OK ${browser.browserType().name()} · synthetic credentials`);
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
