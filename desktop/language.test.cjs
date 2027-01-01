'use strict';

// Each reload gets a fresh document. Only the in-memory native bridge remembers
// a language and a simulated account. No server, Keychain or Windows profile.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright');

const url = pathToFileURL(path.join(__dirname, 'ui', 'index.html')).href;
const server = 'https://console.invalid';
// Deliberately use translatable labels as account data.
const username = 'Impostazioni', password = 'Nome utente';
const load = { action: 'loadServer' };
const resources = {
  devices: [], clients: { clients: [], total: 0 }, resources: { devices: {} },
  events: { events: [] }, backups: [], topology: { devices: [], links: [] },
};

async function check(browser, windows) {
  const page = await browser.newPage({ offline: true, viewport: { width: 960, height: 660 } });
  const calls = [], errors = [];
  let saved, injection, profile = null, launches = 0, navigations = 0, saveFails = false, totp = false;
  page.setDefaultTimeout(5000);
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations++; });
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('websocket', socket => errors.push(socket.url()));
  await page.route(/^https?:\/\//, route => { errors.push(route.request().url()); return route.abort(); });
  await page.exposeFunction('stubRequest', body => {
    calls.push(body);
    if (body.action === 'loadServer') return { status: 200, data: profile };
    if (body.action === 'setLanguage' && ['it', 'en'].includes(body.language)) {
      if (saveFails) return { status: 0, error: 'storage' };
      saved = body.language;
      return { status: 200, data: null };
    }
    if (body.action === 'login') {
      if (totp) return { status: 200, data: { requires_totp: true } };
      if (!profile) return { status: 401, data: null };
      return { status: 200, data: { server, user: { username, role: 'viewer', must_change_password: false } } };
    }
    if (body.action === 'read' && Object.hasOwn(resources, body.resource))
      return { status: 200, data: resources[body.resource] };
    if (body.action === 'logout' || body.action === 'cancel') return { status: 200, data: null };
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

  function verify(...expected) {
    assert.deepEqual(errors, []);
    assert.equal(navigations, launches, 'A language switch reloaded the page');
    assert.deepEqual(calls.splice(0), expected, 'Unexpected native calls');
  }
  async function language(selector, lang) {
    assert.equal(await page.getAttribute('html', 'lang'), lang);
    assert.equal(await page.inputValue(selector), lang);
    assert.equal(await page.getAttribute(selector, 'aria-label'), lang === 'en' ? 'Language' : 'Lingua');
  }
  async function change(selector, lang) {
    await page.selectOption(selector, lang);
    await language(selector, lang);
    verify({ action: 'setLanguage', language: lang });
  }
  async function launch() {
    await injection?.dispose();
    if (saved) injection = await page.addInitScript(lang => { window.__mccLanguage = lang; }, saved);
    if (++launches === 1) await page.goto(url);
    else await page.reload();
    if (profile?.autoLogin) {
      await page.waitForSelector('#window');
      assert.deepEqual(calls.splice(0, 2), [load, {
        action: 'login', server, username, rememberCredentials: true,
        useSavedCredentials: true, autoLogin: true, automatic: true,
      }]);
      calls.sort((a, b) => a.resource.localeCompare(b.resource));
      verify(...Object.keys(resources).sort().map(resource => ({ action: 'read', resource })));
    } else {
      await page.waitForSelector('#server:enabled');
      await language('#login-language', saved ?? 'it');
      verify(load);
    }
  }
  async function beta(selector) {
    const badge = page.locator(selector + ' .beta');
    assert.ok(await badge.isVisible());
    assert.equal(await badge.innerText(), 'BETA');
    const version = require('../frontend/package.json').version;
    const label = await badge.evaluate(el => el.parentElement.textContent);
    assert.ok(label.endsWith(`v${version} BETA`));
  }
  async function dashboard() {
    assert.equal(await page.innerText('h1'), 'Overview');
    assert.deepEqual(await page.locator('nav [data-page]').evaluateAll(buttons => buttons.map(button =>
      [...button.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent).join('').trim())),
      ['Overview', 'Topology', 'Traffic', 'Events', 'Devices', 'Clients', 'Wi-Fi', 'Backups']);
    assert.equal(await page.innerText('#sidebar [data-page=settings]'), 'Settings');
    assert.equal(await page.getAttribute('input[type=search]', 'placeholder'), 'Search');
    assert.equal(await page.innerText('.stat[data-page=devices] .stat-label'), 'Devices online');
    assert.equal(await page.innerText('.stat[data-page=clients] .stat-label'), 'Connected clients');
  }

  await launch();
  await beta('#welcome');
  assert.equal(await page.innerText('#login-title'), 'Accedi alla console');
  await page.fill('#server', server);
  await page.fill('#username', username);
  await page.fill('#password', password);
  await page.check('#remember-credentials');
  await page.check('#auto-login');
  await change('#login-language', 'en');
  assert.equal(await page.innerText('#login-title'), 'Sign in to the console');
  assert.equal(await page.innerText('#submit'), 'Sign in');
  assert.equal(await page.innerText('#offline'), 'Explore the offline demo');
  assert.equal(await page.getAttribute('#username', 'placeholder'), 'Username');
  assert.equal(await page.inputValue('#server'), server);
  assert.equal(await page.inputValue('#username'), username);
  assert.equal(await page.inputValue('#password'), password);
  assert.ok(await page.isChecked('#remember-credentials') && await page.isChecked('#auto-login'));
  await page.click('#submit');
  await page.waitForSelector('#login-error');
  verify({ action: 'login', server, username, password, rememberCredentials: true, autoLogin: true });
  assert.equal(await page.innerText('#login-error'), 'Incorrect username or password.');
  await change('#login-language', 'it');
  assert.equal(await page.innerText('#login-error'), 'Nome utente o password non validi.');

  // Switching during a challenge must not submit, cancel or clear a partial code.
  totp = true;
  await page.fill('#password', password);
  await page.click('#submit');
  await page.waitForSelector('#otp:enabled');
  verify({ action: 'login', server, username, password, rememberCredentials: true, autoLogin: true });
  await page.fill('#otp', '012');
  await page.click('#submit');
  await change('#login-language', 'en');
  assert.equal(await page.innerText('#login-title'), 'Two-factor verification');
  assert.equal(await page.innerText('#login-error'), 'Enter all six digits of the code.');
  assert.equal(await page.inputValue('#otp'), '012');
  await page.click('#back');
  await page.waitForSelector('#server:enabled');
  verify({ action: 'cancel' }, load);
  totp = false;
  await launch();
  assert.equal(await page.innerText('#submit'), 'Sign in');
  assert.equal(await page.inputValue('#password'), '');
  await page.click('#offline');
  await dashboard();
  await page.click('#sidebar [data-page=settings]');
  await beta('main');
  await language('#settings-language', 'en');
  await change('#settings-language', 'it');
  assert.equal(await page.innerText('h1'), 'Impostazioni');
  assert.equal(await page.innerText('#session-name'), 'Modalità demo');
  assert.equal(await page.innerText('nav [data-page=devices]'), 'Dispositivi');
  await page.click('main [data-logout]');
  await page.waitForSelector('#server:enabled');
  await language('#login-language', 'it');
  verify(load);

  // An existing opt-in allows one startup login. Settings must keep the same
  // account and loaded data, even if the username is a translatable string.
  profile = { server, username, hasCredentials: true, autoLogin: true };
  await launch();
  await page.click('#sidebar [data-page=settings]');
  await change('#settings-language', 'en');
  assert.equal(await page.innerText('h1'), 'Settings');
  assert.equal(await page.innerText('#session-name'), username);
  assert.ok((await page.innerText('main')).includes(username + ' · ' + server));
  await page.click('nav [data-page=overview]');
  await dashboard();
  await page.click('#sidebar [data-page=settings]');
  await page.click('main [data-logout]');
  await page.waitForSelector('#server:enabled');
  verify({ action: 'logout' }, load);
  assert.equal(await page.inputValue('#username'), username);
  assert.equal(await page.getAttribute('#password', 'placeholder'), 'Saved password');
  assert.equal(await page.inputValue('#password'), '');
  saveFails = true;
  await change('#login-language', 'it');
  await page.waitForSelector('#language-warning');
  assert.equal(await page.inputValue('#username'), username);
  assert.equal(await page.getAttribute('#password', 'placeholder'), 'Password salvata');
  profile = null;
  await launch();
  assert.equal(await page.innerText('#submit'), 'Sign in');
  console.log('OK ' + browser.browserType().name() + ' · IT/EN login, dashboard, beta, persistence and session');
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
