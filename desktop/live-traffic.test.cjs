'use strict';

// Virtual time and an in-memory native bridge. There is no network, persistent
// profile or real device. Each traffic response has distinguishable samples.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright');

const url = pathToFileURL(path.join(__dirname, 'ui', 'index.html')).href;
const server = 'https://console.invalid', username = 'fixture-viewer';
const login = { action: 'login', server, username, password: 'fixture-only' };
const load = { action: 'loadServer' };
const devices = [
  { id: 82, name: 'Edge', model: 'RB5009', ip_address: '10.0.0.1', device_type: 'router', status: 'online' },
  { id: 37, name: 'Office', model: 'cAP ax', ip_address: '10.0.0.2', device_type: 'wireless_ap', status: 'online' },
];
const snapshot = {
  devices, clients: { total: 0, clients: [] }, resources: { devices: {} },
  topology: { devices, links: [] }, events: { events: [] }, backups: [],
};
const period = 10_000, demoPeriod = 3_000;

async function check(browser, windows) {
  const page = await browser.newPage({ offline: true, reducedMotion: 'reduce' });
  const errors = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('websocket', socket => errors.push(socket.url()));
  await page.route(/^https?:\/\//, route => { errors.push(route.request().url()); return route.abort(); });
  await page.clock.install({ time: new Date('2026-03-16T12:00:00Z') });
  await page.clock.pauseAt(new Date('2026-03-16T12:01:00Z'));
  await page.addInitScript(({ windows, login, snapshot }) => {
    // Keep replies on the page's microtask queue so the polling deadlines are
    // deterministic even when Playwright and the browser run at different speeds.
    const host = window.testHost = { calls: [], next: 'ok', serial: 0, reverse: false };
    async function request(body) {
      host.calls.push(body);
      if (body.action === 'loadServer' || body.action === 'logout') return { status: 200, data: null };
      if (body.action === 'login') return { status: 200, data: {
        server: login.server, user: { username: login.username, role: 'viewer', must_change_password: false },
      } };
      if (body.action !== 'read') return { status: 400 };
      if (Object.hasOwn(snapshot, body.resource)) return { status: 200, data: snapshot[body.resource] };
      if (body.resource !== 'traffic') return { status: 400 };
      const serial = ++host.serial;
      const scenario = host.next;
      host.next = 'ok';
      if (scenario === 'error') return { status: 0, error: 'network' };
      const available = scenario === 'missing' ? ['ether1'] : ['ether1', 'bridge'];
      const names = available.filter(name => !body.ifaces || body.ifaces.includes(name));
      if (host.reverse) names.reverse();
      const interfaces = names.map(name => ({
        name, points: [
          { time: new Date(Date.now() - 60000).toISOString(), rx_bps: 4e6, tx_bps: 1e6 },
          { time: new Date().toISOString(), tx_bps: 2e6,
            rx_bps: (body.deviceId + serial + (name === 'bridge' ? 100 : 0)) * 1e6 },
        ],
      }));
      if (scenario === 'slow') await new Promise(resolve => { host.release = resolve; });
      return { status: 200, data: { interfaces } };
    }
    if (windows) {
      let receive;
      window.chrome ||= {};
      window.chrome.webview = {
        addEventListener(type, cb) { if (type === 'message') receive = cb; },
        async postMessage({ id, ...body }) { receive({ data: { id, response: await request(body) } }); },
      };
    } else {
      window.webkit = { messageHandlers: { mcc: { postMessage: request } } };
    }
  }, { windows, login, snapshot });

  let serial = 0, deviceId = 82, range = '1h';
  const visit = section => page.click('nav [data-page="' + section + '"]');
  const graph = () => page.locator('.plot .down path').last().getAttribute('d');
  const next = scenario => page.evaluate(mode => { window.testHost.next = mode; }, scenario);
  const release = () => page.evaluate(() => { window.testHost.release(); delete window.testHost.release; });
  // Headless Chromium and WebKit keep background pages visible. Simulate the
  // Page Visibility API and restore its native getters when the window returns.
  const hidden = value => page.evaluate(hide => {
    if (hide) {
      Object.defineProperties(document, {
        hidden: { configurable: true, value: true },
        visibilityState: { configurable: true, value: 'hidden' },
      });
    } else {
      delete document.hidden;
      delete document.visibilityState;
    }
    document.dispatchEvent(new Event('visibilitychange'));
  }, value);
  async function drain() {
    const requests = await page.evaluate(() => window.testHost.calls.splice(0));
    assert.deepEqual(errors, []);
    return requests;
  }
  async function quiet(ms) {
    await page.clock.runFor(ms);
    assert.deepEqual(await drain(), [], 'Unexpected background request');
  }
  async function traffic(requests) {
    requests ??= await drain();
    assert.equal(requests.length, 1, 'Expected exactly one traffic read');
    const { ifaces, ...body } = requests[0];
    assert.deepEqual(body, { action: 'read', resource: 'traffic', deviceId, range });
    if (ifaces !== undefined) {
      assert.ok(Array.isArray(ifaces) && ifaces.length && ifaces.every(port => ['ether1', 'bridge'].includes(port)));
      assert.equal(new Set(ifaces).size, ifaces.length);
    }
    serial++;
  }
  async function overview() {
    const calls = await drain();
    const inventory = calls.filter(body => body.resource !== 'traffic');
    assert.deepEqual(inventory.sort((a, b) => a.resource.localeCompare(b.resource)),
      ['clients', 'devices', 'events', 'resources', 'topology'].map(resource => ({ action: 'read', resource })));
    await traffic(calls.filter(body => body.resource === 'traffic'));
  }
  async function poll(delay = period, verify = traffic) {
    await quiet(delay - 1);
    await page.clock.runFor(1);
    await verify();
  }
  async function chart(port, focus) {
    assert.equal(await page.inputValue('#traffic-device'), String(deviceId));
    assert.deepEqual(await page.locator('#traffic-device option').allTextContents(), ['Edge', 'Office']);
    assert.deepEqual(await page.locator('main [data-hours]').evaluateAll(buttons =>
      buttons.map(button => button.dataset.hours)), ['1', '6', '24', '168']);
    assert.equal(await page.getAttribute('main [data-hours][aria-pressed=true]', 'data-hours'),
      range === '7d' ? '168' : range.slice(0, -1));
    const options = await page.locator('#interface option').allTextContents();
    assert.deepEqual(options.sort(), ['bridge', 'ether1']);
    assert.equal(await page.textContent('#interface option:checked'), port);
    const expected = deviceId + serial + (port === 'bridge' ? 100 : 0);
    assert.equal(await page.locator('.rates b').first().innerText(), expected + ',0');
    assert.ok(await graph());
    if (focus) assert.ok(await page.evaluate(selector => document.activeElement.matches(selector), focus),
      'Periodic refresh stole focus from ' + focus);
  }

  await page.goto(url);
  await page.fill('#server', server);
  await page.fill('#username', username);
  await page.fill('#password', login.password);
  await page.click('#submit');
  await page.waitForSelector('#interface');
  const startup = await drain();
  assert.deepEqual(startup.splice(0, 2), [load, login]);
  assert.deepEqual(startup.splice(0, 6).map(body => body.resource).sort(), Object.keys(snapshot).sort());
  await traffic(startup);
  await chart('ether1');
  const initial = await graph();
  await page.focus('#traffic-device');
  await page.hover('.plot');
  const probe = await page.getAttribute('.probe:not([hidden])', 'data-fraction');
  await poll(period, overview);
  await chart('ether1', '#traffic-device');
  assert.notEqual(await graph(), initial);
  assert.equal(await page.getAttribute('.probe:not([hidden])', 'data-fraction'), probe);

  await visit('traffic');
  await poll();
  await chart('ether1');
  deviceId = 37;
  await page.selectOption('#traffic-device', String(deviceId));
  await traffic();
  await chart('ether1');
  range = '7d';
  await page.click('[data-hours="168"]');
  await traffic();
  await page.focus('[data-hours="168"]');
  await poll();
  await chart('ether1', '[data-hours="168"]');
  await page.selectOption('#interface', { label: 'bridge' });
  await chart('bridge');
  await page.focus('#interface');
  await page.evaluate(() => { window.testHost.reverse = true; });
  await poll();
  await chart('bridge', '#interface');

  // Hold a read across several deadlines. The next interval starts when the
  // response arrives, even if it arrived between nominal polling ticks.
  await next('slow');
  await poll();
  await quiet(3 * period + 1234);
  await release();
  await chart('bridge', '#interface');
  for (const scenario of ['error', 'missing']) {
    const good = { path: await graph(), rates: await page.innerText('.rates') };
    await next(scenario);
    await poll();
    await page.waitForSelector('.traffic-status[data-state=stale]');
    assert.deepEqual({ path: await graph(), rates: await page.innerText('.rates') }, good);
    assert.equal(await page.textContent('#interface option:checked'), 'bridge');
    await poll(2 * period);
    await chart('bridge', '#interface');
    assert.equal(await page.locator('.traffic-status[data-state=stale]').count(), 0);
  }

  const lastVisible = await graph();
  await next('slow');
  await poll();
  await hidden(true);
  await release();
  await quiet(3 * period);
  assert.equal(await graph(), lastVisible);
  await hidden(false);
  await traffic();
  await chart('bridge', '#interface');

  // Rapid changes during a slow request must queue only the final range.
  await next('slow');
  await poll();
  await page.click('[data-hours="6"]');
  await page.click('[data-hours="24"]');
  range = '24h';
  await quiet(period);
  await release();
  await traffic();
  await chart('bridge');

  await next('slow');
  await poll();
  await visit('devices');
  await quiet(2 * period);
  await release();
  await quiet(2 * period);
  assert.equal(await page.innerText('h1'), 'Dispositivi');
  assert.equal(await page.locator('.plot').count(), 0);
  await visit('overview');
  await overview();
  await chart('bridge');
  await next('slow');
  await poll(period, overview);
  await page.click('#demo');
  await page.click('dialog [data-logout]');
  await page.waitForSelector('#server:enabled');
  assert.deepEqual(await drain(), [{ action: 'logout' }, load]);
  await release();
  await quiet(3 * period);
  assert.equal(await page.isVisible('#window'), false);
  assert.equal(await page.textContent('main'), '');

  await page.click('#offline');
  for (const section of ['overview', 'traffic']) {
    if (section === 'traffic') await visit(section);
    const before = await graph();
    await quiet(demoPeriod - 1);
    assert.equal(await graph(), before);
    await quiet(1);
    assert.notEqual(await graph(), before, 'Demo stopped updating on ' + section);
  }
  const frozen = await graph();
  await hidden(true);
  await quiet(3 * demoPeriod);
  assert.equal(await graph(), frozen);
  await hidden(false);
  await quiet(demoPeriod);
  assert.notEqual(await graph(), frozen);
  await visit('devices');
  await quiet(3 * demoPeriod);
  console.log('OK ' + browser.browserType().name() + ' · live traffic, selection, retries, cancellation and offline demo');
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
