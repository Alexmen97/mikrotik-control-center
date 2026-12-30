'use strict';

// Exercise the real UI with in-memory stand-ins for the two native bridges.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright');

const server = 'https://console.invalid';
const name = 'Office <mark data-probe>Nord</mark> & Co';
const time = '2026-03-16T12:34:56Z';
const devices = [
  { id: 82, name: 'Edge', model: 'RB5009', ip_address: '10.0.0.1', device_type: 'router', status: 'online' },
  { id: 37, name, model: 'cAP ax', ip_address: '10.0.0.2', device_type: 'wireless_ap', status: 'online' },
];
const data = {
  devices,
  clients: { total: 1, clients: [{ device_id: 37, mac_address: '02:00:00:00:00:01',
    client_type: 'wireless', active: true, hostname: 'Laptop <mark data-probe>1</mark>' }] },
  resources: { devices: { 82: { cpu_load: 15, memory_total: 4000, memory_used: 1500, time } } },
  topology: { devices, links: [{ from_device_id: 82, to_device_id: 37, from_interface: 'ether2' }] },
  events: { events: [{ device_id: 82, event_time: time, severity: 'info', message: 'Link <mark data-probe>up</mark>' }] },
  backups: [{ device_id: 82, filename: 'edge.rsc', backup_type: 'manual', created_at: time, size_bytes: 4096 }],
};
const traffic = { interfaces: [{ name: 'ether1', points: [
  { time, rx_bps: 8e6, tx_bps: 1e6 }, { time: '2026-03-16T12:35:56Z', rx_bps: 12e6, tx_bps: 0 },
] }] };

async function check(browser, windows) {
  const page = await browser.newPage({ offline: true });
  const role = windows ? 'viewer' : 'operator';
  const username = 'test-' + role;
  const login = { action: 'login', server, username, password: 'fixture-only' };
  const load = { action: 'loadServer' };
  const calls = [], loads = [], errors = [];
  let saved = null;
  let expired = false;
  let initialPassword = false;
  page.setDefaultTimeout(5000);
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('websocket', socket => errors.push(socket.url()));
  await page.route(/^https?:\/\//, route => { errors.push(route.request().url()); return route.abort(); });
  await page.exposeFunction('stubRequest', body => {
    const { action, resource } = body;
    if (action === 'loadServer') {
      loads.push(body);
      return { status: 200, data: saved };
    }
    calls.push(body);
    if (action === 'login' && initialPassword) {
      return { status: 200, data: { server, user: { username, role, must_change_password: true } } };
    }
    if (action === 'login') return { status: 200, data: { requires_totp: true } };
    if (action === 'cancel' || action === 'logout') return { status: 200 };
    if (action === 'verify') {
      if (body.code !== '123456') return { status: 401 };
      // The native host remembers an origin only on successful authentication.
      saved = windows ? { server, fingerprint: null } : { server };
      return { status: 200, data: { server, user: { username, role, must_change_password: false } } };
    }
    if (action === 'read') {
      if (expired && resource === 'devices') return { status: 401 };
      if (role === 'viewer' && resource === 'backups') return { status: 403 };
      if (resource === 'traffic') return { status: 200, data: traffic };
      if (Object.hasOwn(data, resource)) return { status: 200, data: data[resource] };
    }
    errors.push(body);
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
  await page.goto(pathToFileURL(path.join(__dirname, 'ui', 'index.html')).href);
  await page.click('#offline');
  assert.deepEqual(loads, [load]);
  await page.click('#demo');
  await page.click('dialog [data-logout]');
  await page.fill('#server', 'http://console.invalid');
  await page.fill('#username', username);
  await page.fill('#password', login.password);
  await page.click('#submit');
  assert.match(await page.innerText('#login-error'), /HTTPS/);
  assert.deepEqual(loads, [load, load]);
  assert.deepEqual(calls, []);

  await page.fill('#server', server);
  await page.click('#submit');
  await page.click('#back');
  await page.waitForSelector('#password:enabled');
  assert.equal(await page.inputValue('#server'), server);
  assert.equal(await page.inputValue('#username'), username);
  assert.deepEqual(loads, [load, load, load]);
  assert.equal(await page.inputValue('#password'), '');
  assert.equal(await page.isVisible('#forget-server'), false);
  await page.fill('#password', login.password);
  await page.click('#submit');
  await page.fill('#otp', '000000');
  assert.equal(await page.inputValue('#password'), '');
  await page.click('#submit');
  await page.locator('#login-error').filter({ hasText: /codice/i }).waitFor();
  assert.equal(await page.inputValue('#otp'), '');
  await page.fill('#otp', '123456');
  await page.click('#submit');
  await page.waitForSelector('#window');
  assert.deepEqual(calls.slice(0, 5), [login, { action: 'cancel' }, login,
    { action: 'verify', code: '000000' }, { action: 'verify', code: '123456' }]);
  assert.deepEqual(calls.slice(5, 11).map(c => c.resource).sort(), Object.keys(data).sort());
  assert.ok((await page.innerText('#session-name')).includes(username));
  assert.equal(await page.isVisible('#notice'), role === 'viewer');
  if (role === 'viewer') assert.match(await page.innerText('#notice'), /backup/i);

  const visit = id => page.click(`#sidebar [data-page="${id}"]`);
  await visit('devices');
  const row = page.locator('main .row[data-device="1"]');
  assert.ok((await row.innerText()).includes(name));
  await row.click();
  assert.ok((await page.innerText('dialog')).includes(name));
  await page.keyboard.press('Escape');
  await page.fill('input[type=search]', 'Office');
  assert.ok((await page.innerText('#results')).includes(name));
  await page.keyboard.press('Escape');
  for (const id of ['clients', 'events', 'topology', 'backups', 'traffic']) {
    await visit(id);
    if (id === 'clients') assert.ok((await page.innerText('main')).includes(data.clients.clients[0].hostname));
    if (id === 'events') assert.ok((await page.innerText('main')).includes(data.events.events[0].message));
    if (id === 'traffic') {
      assert.equal(await page.inputValue('#traffic-device'), '82');
      assert.match(await page.innerText('.rates'), /12,0\s+Mbps/);
      assert.equal(await page.locator('.axis span').count(), 2);
      await page.selectOption('#traffic-device', '37');
      await page.waitForSelector('#interface');
      await page.click('[data-hours="168"]');
      await page.waitForSelector('.plot');
      assert.deepEqual(calls.at(-1), {action:'read', resource:'traffic', deviceId:37, range:'7d'});
    }
    assert.equal(await page.locator('[data-probe]').count(), 0, id);
  }
  await visit('devices');
  expired = true;
  await page.click('#refresh');
  await page.locator('#login-error').filter({ hasText: /scaduta/i }).waitFor();
  assert.equal(await page.isVisible('#window'), false);
  assert.equal(await page.isVisible('#login'), true);
  assert.equal(await page.textContent('#session-name'), '');
  assert.ok(!(await page.textContent('main')).includes(name));
  assert.deepEqual(calls.at(-1), { action: 'logout' });
  await page.waitForSelector('#forget-server');
  assert.deepEqual(loads, [load, load, load, load]);
  assert.equal(await page.inputValue('#server'), server);
  assert.equal(await page.isChecked('#local-cert'), false);
  assert.equal(await page.inputValue('#password'), '');
  assert.deepEqual(calls.find(c => c.resource === 'traffic'),
    { action: 'read', resource: 'traffic', deviceId: 82, range: '1h' });
  for (const call of calls.slice(5, -1)) {
    if (call.resource === 'traffic') {
      assert.ok(devices.some(d => d.id === call.deviceId));
      assert.match(call.range, /^(1h|6h|24h|7d)$/);
    } else assert.deepEqual(call, { action: 'read', resource: call.resource });
  }
  assert.deepEqual(errors, []);
  initialPassword = true;
  await page.fill('#username', username);
  await page.fill('#password', login.password);
  await page.click('#submit');
  await page.locator('#login-error').filter({ hasText: /Cambia la password/ }).waitFor();
  assert.deepEqual(calls.slice(-2), [login, {action:'logout'}]);
  assert.equal(await page.isVisible('#window'), false);
  assert.deepEqual(errors, []);
  console.log(`OK ${browser.browserType().name()} · ${role} · simulated bridge`);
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
