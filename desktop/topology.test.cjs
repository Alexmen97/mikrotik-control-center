'use strict';

// Offline map tests. All sites, devices, addresses, ports and metrics are
// fictional, including the example used to preview a multi-floor installation.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright');

const url = pathToFileURL(path.join(__dirname, 'ui', 'index.html')).href;
const time = Date.parse('2026-03-16T14:32:00Z');
const device = (id, name, octet, device_type, model, status = 'online') =>
  ({ id, name, ip_address: '192.0.2.' + octet, device_type, model, status, ros_version: '7.20.6',
    boot_at: new Date(time - (id + 1) * 36e5).toISOString() });
const cable = (id, from_device_id, to_device_id, from_interface, to_interface) =>
  ({ id, from_device_id, to_device_id, from_interface, to_interface, link_type: 'lldp' });
const way = (deviceId, upstreamDeviceId, viaLinkId) => ({ deviceId, upstreamDeviceId, viaLinkId });

const campus = {
  devices: [
    device(101, 'GW Campus', 1, 'router', 'CCR2004-16G-2S+'),
    device(72, 'Core Campus', 2, 'switch', 'CRS328-24P-4S+'),
    device(43, 'SW Ingresso', 11, 'switch', 'CRS326-24G-2S+'),
    device(83, 'SW Uffici', 12, 'switch', 'CRS326-24G-2S+'),
    device(17, 'AP Ingresso', 21, 'wireless_ap', 'cAP ax'),
    device(67, 'AP Ufficio', 22, 'wireless_ap', 'cAP ax'),
    device(51, 'AP Sala', 23, 'wireless_ap', 'cAP ax', 'offline'),
  ],
  links: [
    cable(1, 72, 101, 'sfp-sfpplus1', 'sfp1'),
    cable(2, 72, 101, 'sfp-sfpplus2', 'sfp2'),
    cable(3, 43, 72, 'sfp1', 'ether3'),
    cable(4, 83, 72, 'sfp1', 'ether4'),
    cable(5, 17, 43, 'ether1', 'ether5'),
    cable(6, 67, 83, 'ether1', 'ether6'),
    cable(7, 51, 83, 'ether1', 'ether7'),
    // A shorter, redundant path must not override the supplied uplink.
    cable(8, 67, 101, 'ether2', 'ether8'),
  ],
  waysUp: [way(72, 101, 1), way(43, 72, 3), way(83, 72, 4), way(17, 43, 5), way(67, 83, 6), way(51, 83, 7)],
};

const oddPort = 'porta "A" & <i data-probe>Nord</i>';
const cycle = {
  devices: [
    device(9, 'Nodo Alfa', 31, 'switch', 'CRS326'),
    device(12, 'Nodo Beta', 32, 'switch', 'CRS328'),
    device(16, 'Nodo Gamma', 33, 'switch', 'CRS326'),
    device(44, 'Archivio <mark data-probe>Nord</mark> & Co', 44, 'wireless_ap', 'cAP ax'),
  ],
  links: [cable(31, 9, 12, oddPort, 'ether2'), cable(32, 12, 16, 'ether3', 'ether4'),
    cable(33, 16, 9, 'ether5', 'ether6'), cable(34, 16, 999, 'ether7', 'not managed')],
  waysUp: [way(9, 12, 31), way(12, 16, 32), way(16, 9, 33)],
};

function snapshot(network) {
  const { devices } = network;
  const active = devices.filter(d => d.status === 'online');
  const clients = Array.from({ length: 42 }, (_, i) => ({
    device_id: active[i % active.length].id, client_type: i % 3 ? 'wireless' : 'wired', active: true,
    mac_address: '02:00:00:00:00:' + i.toString(16).padStart(2, '0'),
  }));
  return {
    devices, clients: { clients, total: clients.length }, topology: network, backups: [],
    resources: { devices: Object.fromEntries(active.map(d =>
      [d.id, { cpu_load: 5 + d.id % 22, memory_total: 2048, memory_used: 700 + d.id }])) },
    events: { events: ['Backup completato', 'Client connesso', 'Collegamento attivo'].map((message, i) =>
      ({ message, device_id: active[i].id, event_time: new Date(time - (i + 1) * 300000).toISOString() })) },
    traffic: { interfaces: [{ name: 'wan', points: Array.from({ length: 61 }, (_, i) => ({
      time: new Date(time - (60 - i) * 60000).toISOString(),
      rx_bps: 1e6 * (130 + 42 * Math.sin(i / 3) + 32 * Math.cos(i * 1.8) + 18 * Math.sin(i / 5)),
      tx_bps: 1e6 * (39 + 14 * Math.cos(i / 4) + 7 * Math.sin(i)),
    })) }] },
  };
}

// Shared by the test and optional screenshot capture. A fresh Playwright page
// starts on the signed-in overview, with the polling clock paused.
async function openMap(page, { windows = false, language = 'it', network = campus } = {}) {
  const calls = [], errors = [];
  const login = { server: 'https://campus.invalid', username: 'operatore' };
  await page.context().setOffline(true);
  page.setDefaultTimeout(5000);
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('websocket', socket => errors.push(socket.url()));
  await page.route(/^https?:\/\//, route => { errors.push(route.request().url()); return route.abort(); });
  await page.clock.install({ time: new Date(time - 60000) });
  await page.clock.pauseAt(new Date(time));
  const data = snapshot(network);
  await page.exposeFunction('stubRequest', body => {
    calls.push(body);
    if (body.action === 'loadServer' || body.action === 'setLanguage') return { status: 200, data: null };
    if (body.action === 'login') return { status: 200, data: { server: login.server,
      user: { username: login.username, role: 'operator', must_change_password: false } } };
    if (body.action === 'read' && Object.hasOwn(data, body.resource)) return { status: 200, data: data[body.resource] };
    errors.push('Unexpected request: ' + body.action);
    return { status: 400 };
  });
  await page.addInitScript(({ windows, language }) => {
    window.__mccLanguage = language;
    if (windows) {
      let receive;
      window.chrome ||= {};
      window.chrome.webview = {
        addEventListener(type, cb) { if (type === 'message') receive = cb; },
        async postMessage({ id, ...body }) { receive({ data: { id, response: await window.stubRequest(body) } }); },
      };
    } else {
      window.webkit = { messageHandlers: { mcc: { postMessage: body => window.stubRequest(body) } } };
    }
  }, { windows, language });
  await page.goto(url);
  await page.fill('#server', login.server);
  await page.fill('#username', login.username);
  await page.fill('#password', 'fixture-only');
  await page.click('#submit');
  await page.waitForSelector('.plot');
  await page.evaluate(async () => { await document.fonts.ready; });
  assert.deepEqual(errors, []);
  assert.deepEqual(calls.splice(0, 2).map(c => c.action), ['loadServer', 'login']);
  assert.deepEqual(calls.splice(0).map(c => c.resource).sort(), Object.keys(data).sort());
  return { calls, errors };
}

async function nodes(page, network) {
  const rows = await page.locator('.topology.large .tree .node[data-node]').evaluateAll(nodes =>
    nodes.map(node => {
      const rect = node.getBoundingClientRect();
      return {
        id: Number(node.dataset.node), parent: node.hasAttribute('data-parent') ? Number(node.dataset.parent) : null,
        index: Number(node.dataset.device), name: node.querySelector('b').textContent,
        ip: node.querySelector('small').textContent, offline: node.querySelector('.dot').classList.contains('offline'),
        title: node.title, x: rect.x, y: rect.y, width: rect.width, height: rect.height,
      };
    }));
  const byId = new Map(rows.map(n => [n.id, n]));
  assert.equal(rows.length, network.devices.length, 'Parallel and redundant links must not duplicate nodes');
  assert.equal(byId.size, rows.length);
  for (const [index, device] of network.devices.entries()) {
    const node = byId.get(device.id);
    assert.ok(node, 'Missing ' + device.name);
    assert.equal(node.index, index);
    assert.equal(node.name, device.name);
    assert.equal(node.ip, device.ip_address);
    assert.equal(node.offline, device.status === 'offline');
    assert.ok(node.width > 0 && node.height > 0);
    const visited = new Set([node.id]);
    for (let parent = node.parent; parent !== null; parent = byId.get(parent).parent) {
      assert.ok(byId.has(parent) && !visited.has(parent), 'Invalid parent chain for ' + device.name);
      visited.add(parent);
    }
  }
  return byId;
}

async function compact(page) {
  const overflow = await page.evaluate(() => [document.documentElement, document.querySelector('main')]
    .some(el => el.scrollWidth > el.clientWidth + 1));
  assert.equal(overflow, false, 'The map should scroll within its panel');
}

async function check(browser, windows, network) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, reducedMotion: 'reduce' });
  const { calls, errors } = await openMap(page, { windows, network });
  const preview = page.locator('.topology .tree .node[data-node]');
  assert.ok(await preview.count() > 0);
  assert.equal(await page.locator('[data-probe]').count(), 0);
  if (network !== cycle) {
    const core = page.locator('.topology .tree [data-node="72"]');
    assert.equal(await core.getAttribute('data-parent'), '101');
    assert.match(await core.getAttribute('title'), /sfp-sfpplus1/);
    assert.match(await core.getAttribute('title'), /sfp-sfpplus2/);
  }
  await compact(page);
  await page.click('.topology [data-page="topology"]');
  assert.equal(await page.innerText('.topology.large h2'), 'Mappa della rete');
  const tree = await nodes(page, network);
  const map = page.locator('.map-viewport');
  await page.click('[data-zoom="in"]');
  assert.ok(parseInt(await page.innerText('[data-zoom="reset"]')) > 100);
  await page.click('[data-zoom="fit"]');
  assert.ok(await map.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1));
  await page.click('[data-zoom="reset"]');
  assert.equal(await page.innerText('[data-zoom="reset"]'), '100%');
  if (network === cycle) {
    assert.equal(tree.get(44).parent, null);
    assert.equal([...tree.values()].filter(node => node.parent === null).length, 2);
    assert.ok(tree.get(9).title.includes(oddPort));
  } else {
    assert.equal(tree.get(101).parent, null);
    for (const { deviceId, upstreamDeviceId } of campus.waysUp) {
      const node = tree.get(deviceId), parent = tree.get(upstreamDeviceId);
      assert.equal(node.parent, upstreamDeviceId, node.name);
      assert.ok(node.y >= parent.y + parent.height - 1, node.name + ' must be below its upstream');
    }
    assert.match(await page.innerText('.topology.large .heading'), /\b6\b.*online/i);
    assert.ok(tree.get(72).title.includes('sfp-sfpplus1') && tree.get(72).title.includes('sfp-sfpplus2'));
    assert.equal(await page.innerText('.map-point [data-node="72"] em'), '×2');
    await page.focus('.map-point [data-node="67"]');
    assert.equal(await page.locator('.map-extra.active').count(), 1);
    await page.focus('.map-point [data-node="17"]');
    assert.equal(await page.locator('.map-extra.active').count(), 0);
  }
  const chosen = network === cycle ? 44 : 67;
  await page.click('.topology .tree [data-node="' + chosen + '"]');
  assert.equal(await page.textContent('dialog[open] h2'), tree.get(chosen).name);
  assert.ok((await page.innerText('dialog dl')).includes(tree.get(chosen).ip));
  assert.equal(await page.getAttribute('dialog [data-traffic]', 'data-traffic'), String(chosen));
  assert.equal(await page.locator('[data-probe]').count(), 0);
  await page.keyboard.press('Escape');
  const links = page.locator('details.map-links');
  assert.equal(await links.count(), 1);
  {
    if (!(await links.evaluate(el => el.open))) await links.locator('summary').click();
    const ports = await links.innerText();
    assert.ok(await links.evaluate(el => el.getBoundingClientRect().bottom <= el.parentElement.getBoundingClientRect().bottom + 1));
    for (const link of network.links.filter(link => tree.has(link.to_device_id))) {
      assert.ok(ports.includes(link.from_interface), 'Missing source port ' + link.from_interface);
      assert.ok(ports.includes(link.to_interface), 'Missing destination port ' + link.to_interface);
    }
    assert.equal(await page.locator('[data-probe]').count(), 0);
  }
  await page.click('#sidebar [data-page=settings]');
  await page.selectOption('#settings-language', 'en');
  await page.click('nav [data-page=topology]');
  assert.equal(await page.innerText('.topology.large h2'), 'Network map');
  assert.equal(await page.innerText('h1'), 'Topology');
  await page.setViewportSize({ width: 960, height: 660 });
  await compact(page);
  const translated = await nodes(page, network);
  for (const node of translated.values()) assert.equal(node.parent, tree.get(node.id).parent);
  assert.deepEqual(calls, [{ action: 'setLanguage', language: 'en' }]);
  assert.deepEqual(errors, []);
  await page.close();
}

module.exports = { openMap, campus };
if (require.main === module) (async () => {
  const reversed = Object.fromEntries(Object.entries(campus).map(([key, rows]) => [key, [...rows].reverse()]));
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
    try {
      for (const network of [campus, reversed, cycle]) await check(browser, engine === chromium, network);
      console.log('OK ' + engine.name() + ' · hierarchy, ports, reversed order, cycles, isolated device, IT/EN and compact map');
    } finally { await browser.close(); }
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
