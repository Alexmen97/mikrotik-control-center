'use strict';

// Only the desktop UI runs here. Virtual time and an in-memory native bridge
// make every refresh, error and late response deterministic on both engines.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright');

const url = pathToFileURL(path.join(__dirname, 'ui', 'index.html')).href;
const login = { action: 'login', server: 'https://console.invalid', username: 'viewer', password: 'fixture-only' };
const load = { action: 'loadServer' };
const period = 10_000;
const inventory = ['clients', 'devices', 'events', 'resources', 'topology'];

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
  await page.addInitScript(({ windows, login }) => {
    const host = window.testHost = { calls: [], version: 0, failure: '', slow: false, traffic: 0 };
    async function request(body) {
      host.calls.push(body);
      if (body.action === 'loadServer' || body.action === 'logout') return { status: 200, data: null };
      if (body.action === 'login') return { status: 200, data: { server: login.server,
        user: { username: login.username, role: 'viewer', must_change_password: false } } };
      if (body.action !== 'read') return { status: 400 };
      const { resource } = body;
      if (resource === 'traffic') {
        host.traffic++;
        const interfaces = ['ether1', 'bridge'].map((name, i) => ({ name, points: [
          { time: new Date(Date.now() - 60000).toISOString(), rx_bps: 1e6, tx_bps: 1e6 },
          { time: new Date().toISOString(), rx_bps: (10 + i * 100 + host.traffic) * 1e6, tx_bps: 2e6 },
        ] }));
        return { status: 200, data: { interfaces } };
      }
      if (resource === host.failure) return { status: 0, error: 'network' };
      // Capture the data version before blocking, so an obsolete reply cannot
      // accidentally contain the current inventory.
      const v = host.version;
      if (resource === 'devices' && host.slow) {
        host.slow = false;
        await new Promise(resolve => { host.release = resolve; });
      }
      const devices = [
        { id: 82, name: 'Edge', model: 'RB5009', ip_address: '10.0.0.1', device_type: 'router', status: 'online' },
        { id: 37, name: 'Office ' + v, model: 'cAP ax', ip_address: '10.0.0.2', device_type: 'wireless_ap',
          status: v % 2 ? 'online' : 'offline' },
      ];
      if (v % 2) devices.reverse();
      const clients = Array.from({ length: v + 2 }, (_, i) => ({
        device_id: i ? 37 : 82, client_type: i ? 'wireless' : 'wired', active: true,
        mac_address: '02:00:00:00:00:' + String(i).padStart(2, '0'),
      }));
      const data = {
        devices, clients: { total: clients.length, clients },
        resources: { devices: { 82: { cpu_load: 10 + v },
          37: { cpu_load: 37 + v, memory_total: 4096, memory_used: 1024 } } },
        topology: { devices, links: [{ id: 11, from_device_id: 37, to_device_id: 82,
          from_interface: 'uplink-' + v, to_interface: 'ether' + (v + 1) }],
          waysUp: [{ deviceId: 37, upstreamDeviceId: 82, viaLinkId: 11 }] },
        events: { events: Array.from({ length: v + 3 }, (_, i) => ({ message: 'Event ' + i })) },
        backups: [{ device_id: 82, filename: 'startup.rsc', backup_type: 'manual', size_bytes: 4096 }],
      };
      return Object.hasOwn(data, resource) ? { status: 200, data: data[resource] } : { status: 400 };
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
  }, { windows, login });

  const configure = (version, failure = '', slow = false) => page.evaluate(options => {
    Object.assign(window.testHost, options);
  }, { version, failure, slow });
  const release = () => page.evaluate(() => { window.testHost.release(); delete window.testHost.release; });
  const visit = section => page.click('nav [data-page="' + section + '"]');
  const rates = () => page.innerText('.rates');
  const timestamp = () => page.innerText('#timestamp');
  const graph = () => page.locator('.plot .down path').last().getAttribute('d');
  // Headless tabs stay visible in both engines. Simulate the Page Visibility
  // event and restore the browser getters on return.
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
    const calls = await page.evaluate(() => window.testHost.calls.splice(0));
    assert.deepEqual(errors, []);
    return calls;
  }
  async function quiet(ms) {
    await page.clock.runFor(ms);
    assert.deepEqual(await drain(), [], 'Unexpected native request');
  }
  let range = '1h';
  async function reads(expected, calls) {
    calls ??= await drain();
    assert.deepEqual(calls.map(c => c.resource).sort(), [...expected].sort());
    for (const call of calls) {
      if (call.resource === 'traffic') {
        const { ifaces, ...body } = call;
        assert.deepEqual(body, { action: 'read', resource: 'traffic', deviceId: 82, range });
      } else assert.deepEqual(call, { action: 'read', resource: call.resource });
    }
  }
  async function tick(version, failure = '', slow = false, remaining = period) {
    await configure(version, failure, slow);
    await quiet(remaining - 1);
    await page.clock.runFor(1);
    await reads([...inventory, 'traffic']);
  }
  async function overview(v, cpuVersion = v) {
    const cards = await page.locator('main .stats [data-page]').evaluateAll(items =>
      Object.fromEntries(items.map(item => [item.dataset.page, item.querySelector('strong').textContent.replace(/\s+/g, '')])));
    assert.deepEqual(cards, { devices: (1 + v % 2) + '/2', clients: String(v + 2), wifi: String(v + 1), events: String(v + 3) });
    const root = page.locator('.topology .tree .node[data-node="82"]');
    const child = page.locator('.topology .tree .node[data-node="37"]');
    assert.equal(await root.getAttribute('data-parent'), null);
    assert.equal(await child.getAttribute('data-parent'), '82');
    assert.equal(await root.locator('b').textContent(), 'Edge');
    assert.equal(await child.locator('b').textContent(), 'Office ' + v);
    assert.match(await root.getAttribute('title'), new RegExp('\\bether' + (v + 1) + '\\b'));
    assert.match(await child.getAttribute('title'), new RegExp('\\buplink-' + v + '\\b'));
    const cpu = await page.locator('main .row[data-device]').evaluateAll(rows =>
      Object.fromEntries(rows.map(row => [row.querySelector('strong').textContent.trim(), row.querySelector('meter')?.value])));
    assert.deepEqual(cpu, { Edge: 10 + cpuVersion, ['Office ' + v]: 37 + cpuVersion });
    assert.equal(await page.inputValue('#traffic-device'), '82');
    assert.equal(await page.textContent('#interface option:checked'), 'bridge');
    assert.equal(await page.getAttribute('[data-hours="24"]', 'aria-pressed'), 'true');
  }

  await page.goto(url);
  await page.fill('#server', login.server);
  await page.fill('#username', login.username);
  await page.fill('#password', login.password);
  await page.click('#submit');
  await page.waitForSelector('#interface');
  const startup = await drain();
  assert.deepEqual(startup.splice(0, 2), [load, login]);
  await reads([...inventory, 'backups', 'traffic'], startup);
  range = '24h';
  await page.click('[data-hours="24"]');
  await page.selectOption('#interface', { label: 'bridge' });
  await reads(['traffic']);
  await overview(0);
  const first = await timestamp();
  await page.fill('input[type=search]', 'Office');
  await tick(1);
  await overview(1);
  assert.notEqual(await timestamp(), first);
  assert.ok(await page.evaluate(() => document.activeElement.matches('input[type=search]')));
  assert.equal(await page.inputValue('input[type=search]'), 'Office');
  assert.match(await page.innerText('#results'), /Office 1/);
  await page.click('#results [data-device]');
  assert.equal(await page.innerText('dialog[open] h2'), 'Office 1');
  await tick(2);
  await overview(2);
  assert.equal(await page.innerText('dialog[open] h2'), 'Office 2');
  assert.equal(await page.getAttribute('dialog [data-traffic]', 'data-traffic'), '37');
  assert.match(await page.innerText('dialog dl'), /39%\s*\/\s*25%/);
  await page.keyboard.press('Escape');

  // A short trip to the traffic page should reuse the fresh overview.
  await visit('traffic');
  await quiet(3000);
  await visit('overview');
  // A full failure keeps the last snapshot. A partial failure keeps the last
  // valid section while successful sections advance to the new revision.
  await tick(3, 'devices', false, period - 3000);
  await overview(2);
  assert.ok(await page.isVisible('#notice'));
  await tick(4);
  await overview(4);
  assert.equal(await page.isVisible('#notice'), false);
  await tick(5, 'resources');
  await overview(5, 4);
  assert.ok(await page.isVisible('#notice'));
  await tick(6);
  await overview(6);
  assert.equal(await page.isVisible('#notice'), false);

  // Slow inventory must neither overlap itself nor block traffic samples.
  await tick(7, '', true);
  const previous = await rates();
  await page.clock.runFor(2 * period);
  await reads(['traffic', 'traffic']);
  assert.notEqual(await rates(), previous);
  await overview(6);
  await release();
  await overview(7);
  await tick(8, '', true);
  await visit('backups');
  assert.match(await page.innerText('main'), /startup\.rsc/);
  await quiet(2 * period);
  await release();
  await visit('devices');
  assert.match(await page.innerText('main'), /Office 7/);
  await quiet(period);
  await configure(9);
  await visit('overview');
  await reads([...inventory, 'traffic']);
  await overview(9);
  await hidden(true);
  await quiet(2 * period);
  await configure(10);
  await hidden(false);
  await reads([...inventory, 'traffic']);
  await overview(10);

  await tick(11, '', true);
  await page.click('#demo');
  await page.click('dialog [data-logout]');
  await page.waitForSelector('#server:enabled');
  assert.deepEqual(await drain(), [{ action: 'logout' }, load]);
  await release();
  await quiet(3 * period);
  assert.equal(await page.textContent('main'), '');
  assert.equal(await page.isVisible('#window'), false);

  // The offline demo has two distinct schedules and never contacts the bridge.
  await page.click('#offline');
  const latency = () => page.innerText('main .stats [data-page=traffic] strong');
  const usage = () => page.locator('main .row meter').evaluateAll(items => items.map(meter => meter.value));
  const start = { graph: await graph(), latency: await latency(), usage: await usage() };
  await quiet(3000);
  assert.notEqual(await graph(), start.graph);
  await quiet(6999);
  const before = await graph();
  assert.equal(await latency(), start.latency);
  assert.deepEqual(await usage(), start.usage);
  await quiet(1);
  assert.notEqual(await latency(), start.latency);
  assert.notDeepEqual(await usage(), start.usage);
  assert.equal(await graph(), before);
  console.log('OK ' + browser.browserType().name() + ' · live overview, identity, retries, visibility and demo');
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
