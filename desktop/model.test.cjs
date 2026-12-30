'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createRequire } = require('node:module');
const model = require('./ui/model.js');
// Reuse the frontend's development dependency, never bundled in the app.
const fc = createRequire(require.resolve('../frontend/package.json'))('fast-check');

const time = '2026-03-16T12:34:56.000Z';
const router = {
  id: 82, name: 'Edge <A&B>', model: 'RB5009', device_type: 'router', ip_address: '10.0.0.1',
  status: 'online', wifi_role: 'controller', ros_version: '7.20.6', api_username: 'not-for-ui',
};
const ap = { id: 4, name: 'Office', device_type: 'wireless_ap', status: 'offline' };
const devices = [router, ap];

test('joins by server ID, gives the UI dense indices and copies only display fields', () => {
  const boot_at = new Date(Date.now() - 42.25 * 3600000).toISOString();
  const ssid = 'Studio <1>';
  const data = {
    devices: [{ ...router, boot_at }, { ...ap, boot_at }],
    resources: { devices: { 82: { cpu_load: 12.5, memory_total: 1000, memory_used: 400, time } } },
    clients: { total: 605, clients: [
      { device_id: 4, mac_address: '02:00:00:00:00:01', custom_name: 'Desk & Co', hostname: 'mac',
        device_category: 'computer', client_type: 'wireless', active: true, ssid },
      { device_id: 4, mac_address: '02:00:00:00:00:02', hostname: 'nas', device_category: 'server',
        client_type: 'wired', interface_name: 'ether2' },
      { device_id: 99, mac_address: '02:00:00:00:00:03', client_type: 'wireless', device_category: 'phone' },
    ] },
    events: { events: [
      { device_id: 82, message: 'Load < 20%', event_time: time, severity: 'warning', topic: 'system' },
      { device_id: null, message: 'Login', event_time: 'bad' },
    ] },
    backups: [{ device_id: 82, created_at: time, size_bytes: 1536, filename: 'a.rsc',
      backup_type: 'scheduled', file_path: '/private/a.rsc' }],
    topology: { links: [
      { from_device_id: 82, to_device_id: 4, from_interface: 'ether1', to_interface: 'bridge' },
      { from_device_id: 4, to_device_id: 82 }, { from_device_id: 4, to_device_id: 99 },
      { from_device_id: 4, to_device_id: null }, { from_device_id: 4, to_device_id: 4 },
    ] },
  };
  const original = structuredClone(data);
  const view = model.snapshot(data);
  const [a, b] = view.devices;
  assert.deepEqual(data, original);
  assert.deepEqual(view.unavailable, []);
  assert.deepEqual(a, {
    id: 0, serverId: 82, name: router.name, type: 'router', model: 'RB5009', ip: '10.0.0.1',
    cpu: 12.5, ram: 40, uptime: '1g 18h', ros: '7.20.6', status: 'online', wifi: false, count: 0,
  });
  assert.deepEqual([b.id, b.type, b.wifi, b.count, b.uptime], [1, 'ap', true, 2, '—']);
  assert.equal(view.clientTotal, 605);
  assert.equal(view.clients[0].device, b);
  assert.equal(view.clients[0].link, 'Wi-Fi · ' + ssid);
  assert.deepEqual(view.clients.map(c => [c.id, c.name, c.wifi, c.icon]), [
    [0, 'Desk & Co', true, 'laptop'], [1, 'nas', false, 'server'], [2, '02:00:00:00:00:03', true, 'smartphone'],
  ]);
  assert.equal(view.clients[2].device, null);
  const formatted = new Date(time).toLocaleString('it-IT', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  assert.deepEqual(view.events[0], { device: a, message: 'Load < 20%', severity: 'warning', topic: 'system', time: formatted });
  assert.equal(view.events[1].device, null);
  assert.equal(view.events[1].time, '—');
  assert.deepEqual(view.backups, [{ device: a, time: formatted, size: '1,5 KiB', filename: 'a.rsc', type: 'scheduled' }]);
  assert.deepEqual(view.links, [
    { from: a, to: b, fromPort: 'ether1', toPort: 'bridge' }, { from: b, to: a, fromPort: '—', toPort: '—' },
  ]);
  assert.doesNotThrow(() => JSON.stringify(view));
});

test('rejects invalid inventories and distinguishes empty lists from unavailable responses', () => {
  for (const value of [undefined, {}, [null], [router, router], [{ id: '82' }], [{ id: 0 }], [{ id: 1.5 }]]) {
    assert.throws(() => model.snapshot({ devices: value }), TypeError);
  }
  const empty = model.snapshot({
    devices: [], clients: { clients: [], total: 0 }, resources: { devices: {} },
    events: { events: [] }, backups: [], topology: { links: [] },
  });
  assert.deepEqual(empty.unavailable, []);
  assert.equal(empty.clientTotal, 0);
  for (const payload of [{ devices }, {
    devices, clients: { clients: [null], total: 1 }, resources: { devices: [] },
    events: { events: [{}] }, backups: { error: 'forbidden' }, topology: { links: [false] },
  }]) {
    const view = model.snapshot(payload);
    assert.deepEqual(view.unavailable.sort(), ['backups', 'clients', 'events', 'resources', 'topology']);
    assert.equal(view.clientTotal, null);
    assert.equal(view.devices[0].cpu, null);
    assert.equal(view.devices[0].ram, null);
  }
});

test('uses explicit radio roles and distinguishes zero from absent or impossible measurements', () => {
  const view = model.snapshot({
    devices: [{ ...router, wifi_role: 'standalone' }, { id: 3, device_type: 'wisp' },
      { id: 1, device_type: 'switch' }, { id: 2, device_type: '__proto__', status: 'up' }],
    resources: { devices: {
      82: { cpu_load: 0, memory_total: 100, memory_used: 0 },
      3: { cpu_load: null, memory_total: 0, memory_used: 0 },
      1: { cpu_load: 101, memory_total: 10, memory_used: 11 },
      2: { cpu_load: '9', memory_total: 12, memory_used: null },
    } },
  });
  assert.deepEqual(view.devices.map(d => [d.type, d.wifi, d.cpu, d.ram]), [
    ['router', true, 0, 0], ['wifi', true, null, null], ['switch', false, null, null], ['other', false, null, null],
  ]);
  assert.equal(view.devices[3].status, 'unknown');
});

function overviewFixture() {
  return model.snapshot({
    devices,
    resources: { devices: {
      82: { cpu_load: 0, memory_used: 40, memory_total: 100 },
      4: { cpu_load: 21, memory_used: 30, memory_total: 50 },
    } },
    clients: { total: 605, clients: [
      { mac_address: '02:00:00:00:00:01', device_id: 4, client_type: 'wireless' },
      { mac_address: '02:00:00:00:00:02', device_id: null },
    ] },
    events: { events: [{ device_id: 4, message: 'Radio', event_time: time }, { message: 'Login' }] },
    topology: { links: [{ from_device_id: 82, to_device_id: 4, from_interface: 'ether2' }] },
    backups: [{ device_id: 4, filename: 'ap.rsc', created_at: time, size_bytes: 1536 }],
  });
}

test('overview rejoins stale sections and unpolled backups by server ID after a reorder', () => {
  const previous = overviewFixture();
  const next = model.overview({
    devices: [{ ...ap, name: 'Renamed', status: 'online' }, router],
    resources: { devices: { 4: null } }, clients: { clients: [null], total: 1 },
  }, previous);
  assert.deepEqual(next.unavailable, []);
  assert.deepEqual([...next.stale].sort(), ['clients', 'events', 'resources', 'topology']);
  const [office, edge] = next.devices;
  assert.deepEqual(next.devices.map(d => [d.id, d.serverId, d.cpu, d.ram, d.count]), [
    [0, 4, 21, 60, 1], [1, 82, 0, 40, 0],
  ]);
  assert.equal(office.name, 'Renamed');
  assert.equal(office.status, 'online');
  assert.equal(next.clientTotal, 605);
  assert.equal(next.clients[0].device, office);
  assert.equal(next.clients[1].device, null);
  assert.equal(next.events[0].device, office);
  assert.equal(next.links[0].from, edge);
  assert.equal(next.links[0].to, office);
  assert.equal(next.links[0].fromPort, 'ether2');
  assert.equal(next.backups[0].device, office);
  assert.equal(next.backups[0].size, '1,5 KiB');
  for (const [row, key] of [[next.events[0], 'time'], [next.backups[0], 'time'], [next.backups[0], 'size']]) {
    assert.equal(typeof Object.getOwnPropertyDescriptor(row, key).get, 'function');
  }
  assert.equal(previous.clients[0].device, previous.devices[1]);
  assert.equal(previous.backups[0].device, previous.devices[1]);
  assert.equal(previous.devices[1].name, 'Office');
});

test('overview never assigns a removed device’s data to its replacement at the same index', () => {
  const next = model.overview({ devices: [router, { ...ap, id: 5 }] }, overviewFixture());
  assert.deepEqual(next.devices.map(d => [d.serverId, d.cpu, d.ram, d.count]), [
    [82, 0, 40, 0], [5, null, null, 0],
  ]);
  assert.deepEqual(next.unavailable, ['clients']);
  assert.ok(!next.stale.includes('clients'));
  assert.equal(next.clientTotal, null);
  assert.deepEqual(next.clients, []);
  assert.deepEqual(next.links, []);
  assert.deepEqual(next.events.map(e => e.message), ['Login']);
  assert.equal(next.backups[0].filename, 'ap.rsc');
  assert.equal(next.backups[0].device, null);
});

test('overview discards denied sections on 403 and cannot resurrect them on a later outage', () => {
  const denied = new Set(['resources', 'clients', 'events', 'topology']);
  const restricted = model.overview({ devices }, overviewFixture(), denied);
  for (const view of [restricted, model.overview({ devices }, restricted)]) {
    assert.deepEqual(new Set(view.unavailable), denied);
    assert.deepEqual(view.stale, []);
    assert.ok(view.devices.every(d => d.cpu === null && d.ram === null && d.count === 0));
    assert.equal(view.clientTotal, null);
    assert.deepEqual(view.clients, []);
    assert.deepEqual(view.events, []);
    assert.deepEqual(view.links, []);
    assert.equal(view.backups[0].device, view.devices[1]);
  }
});

test('overview recovers section by section and treats fresh empty responses as authoritative', () => {
  const initial = overviewFixture();
  for (const invalid of [undefined, [router, router]]) {
    assert.throws(() => model.overview({ devices: invalid }, initial), TypeError);
  }
  const failed = model.overview({ devices }, initial);
  const partial = model.overview({
    devices, resources: { devices: { 4: { cpu_load: 7 } } }, events: { events: [] },
  }, failed);
  assert.deepEqual([...partial.stale].sort(), ['clients', 'topology']);
  assert.equal(partial.devices[1].count, 1);
  assert.equal(partial.devices[1].cpu, 7);
  assert.equal(partial.devices[1].ram, null);
  assert.deepEqual(partial.events, []);
  const recovered = model.overview({
    devices, clients: { clients: [], total: 0 }, resources: { devices: {} },
    events: { events: [{ message: 'New' }] }, topology: { links: [] },
  }, partial);
  assert.deepEqual(recovered.stale, []);
  assert.deepEqual(recovered.unavailable, []);
  assert.equal(recovered.clientTotal, 0);
  assert.deepEqual(recovered.clients, []);
  assert.ok(recovered.devices.every(d => d.count === 0 && d.cpu === null));
  assert.deepEqual(recovered.events.map(e => e.message), ['New']);
  assert.deepEqual(recovered.links, []);
  assert.equal(recovered.backups[0].device, recovered.devices[1]);
  const absent = model.overview({ devices }, model.snapshot({ devices }));
  assert.ok(absent.unavailable.includes('backups'));
  assert.deepEqual(absent.backups, []);
});

const core = { id: 19, name: 'Core', device_type: 'switch' };
const inventory = [core, router, ap];
const cables = [
  { from_device_id: 19, to_device_id: 82, from_interface: 'ether1', to_interface: 'ether2' },
  { from_device_id: 4, to_device_id: 19, from_interface: 'ether5', to_interface: 'ether7' },
];
const waysUp = [{ deviceId: 19, upstreamDeviceId: 82 }, { deviceId: 4, upstreamDeviceId: 19 }];
function networkOf(topology, list = inventory) {
  const view = model.snapshot({ devices: list, topology });
  assert.ok(!view.unavailable.includes('topology'));
  checkNetwork(view);
  return view.network;
}

function checkNetwork(view) {
  const { nodes, edges } = view.network;
  const byId = new Map(nodes.map(n => [n.id, n]));
  assert.equal(byId.size, nodes.length);
  for (const n of nodes) {
    assert.equal(typeof n.id, 'string');
    assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y));
    if (n.kind === 'device') assert.equal(n.device, view.devices.find(d => String(d.serverId) === n.id));
    const seen = new Set([n.id]);
    for (let id = n.parent; id != null; id = byId.get(id).parent) {
      assert.ok(byId.has(id) && !seen.has(id), 'Missing parent or cycle at ' + id);
      seen.add(id);
    }
  }
  for (const e of edges) assert.ok(byId.has(e.source) && byId.has(e.target) && e.source !== e.target);
}

test('automatic web layout uses the gateway and separates cables without IDs, ignoring saved positions', () => {
  const topology = { links: cables, waysUp, layout: { positions: { 82: { x: 789, y: 999 } } } };
  const copy = structuredClone(topology);
  const { nodes, edges } = networkOf(topology);
  assert.deepEqual(topology, copy);
  const [sw, gateway, office] = nodes;
  assert.equal(gateway.gateway, true);
  assert.equal(gateway.parent, undefined);
  assert.equal(gateway.name, router.name);
  assert.equal(sw.parent, gateway.id);
  assert.equal(office.parent, sw.id);
  assert.ok(gateway.y < sw.y && sw.y < office.y);
  assert.notEqual(gateway.y, 999);
  assert.deepEqual(edges.map(e => [e.source, e.target, e.label]), [
    ['19', '82', 'ether1 ↔ ether2'], ['4', '19', 'ether5 ↔ ether7'],
  ]);
  assert.ok(!JSON.stringify(nodes).includes('not-for-ui'));
});

test('device types fall back to topology by server ID only for a reduced inventory', () => {
  const reduced = [core, {id: 82, name: router.name}, {id: 4, device_type: ['router']}, {id: 9}];
  const topology = {
    devices: [null, ap, {id: 999, name: 'Outside'}, router, {id: 19, device_type: 'router'},
      {id: 9, device_type: 'router'}, {id: 9, device_type: 'switch'}],
    links: cables, waysUp,
  };
  const map = networkOf(topology, reduced);
  assert.deepEqual(map.nodes.map(n => [n.id, n.type]), [
    ['19', 'switch'], ['82', 'router'], ['4', 'ap'], ['9', 'other'],
  ]);
  assert.equal(map.nodes[1].gateway, true);
  assert.equal(map.nodes[2].device.wifi, true);
  assert.equal(networkOf({links: [], devices:[{id: '82', device_type: 'router'}]}, reduced).nodes[1].type, 'other');
  const initial = model.snapshot({ devices: reduced, topology });
  const stale = model.overview({ devices: [...reduced].reverse() }, initial);
  assert.equal(stale.devices[2].type, 'router');
  assert.equal(stale.devices[1].wifi, true);
  assert.equal(model.overview({ devices: reduced }, stale, new Set(['topology'])).devices[1].type, 'other');
});

test('STP resolves the root without waysUp and loops keep all their physical links', () => {
  const bridges = [
    { device_id: 4, bridge_id: '8000.AA' },
    { device_id: 19, root_bridge_id: '8000.aa' },
  ];
  const stp = networkOf({ links: cables, bridges, upstreams: [
    {deviceId: 19, upstreamDeviceId: 4, confidence: 'resolved'},
  ] });
  assert.equal(stp.nodes.find(n => !n.parent).id, '4');
  const ring = networkOf({
    links: [...cables, {from_device_id: 82, to_device_id: 4}],
    waysUp: [...waysUp, {deviceId: 82, upstreamDeviceId: 4}],
  });
  assert.deepEqual(ring.nodes.filter(n => !n.parent).map(n => n.id), ['82']);
  assert.equal(ring.edges.length, 3);
});

test('a redundant AP-to-gateway link never replaces the explicit core parent in a triangle', () => {
  const links = [...cables, { from_device_id: 4, to_device_id: 82, from_interface: 'ether9' }];
  for (const order of [links, [...links].reverse()]) {
    const map = networkOf({ links: order, waysUp });
    assert.equal(map.nodes.find(n => n.id === '19').parent, '82');
    assert.equal(map.nodes.find(n => n.id === '4').parent, '19');
    assert.equal(map.edges.length, 3);
    assert.ok(map.edges.some(e => e.source === '4' && e.target === '82'));
    const parallel = networkOf({ links: [...order, { ...cables[0], from_interface: 'ether6' }], waysUp });
    assert.deepEqual(parallel.edges.filter(e => e.source === '19').map(e => e.label),
      ['ether1 ↔ ether2', 'ether6 ↔ ether2']);
  }
});

test('without STP or waysUp, a tie favours a router, then a switch regardless of inventory order', () => {
  const triangle = [...cables, { from_device_id: 4, to_device_id: 82 }];
  for (const list of [[ap, core, router], [router, core, ap]]) {
    const map = networkOf({ links: triangle }, list);
    assert.deepEqual(map.nodes.filter(n => !n.parent).map(n => n.id), ['82']);
  }
  const pair = networkOf({ links: [cables[1]] }, [ap, core]);
  assert.equal(pair.nodes.find(n => n.id === '4').parent, '19');
});

test('parallel cables, blocked paths, folded VLANs and hidden links match the web map', () => {
  const map = networkOf({ links: [
    ...cables, { from_device_id: 82, to_device_id: 19, from_interface: 'ether2', to_interface: 'ether1' },
    { from_device_id: 19, to_device_id: 82, from_interface: 'ether3', stp_role: 'alternate' },
    { from_device_id: 19, to_device_id: 82, from_interface: 'vlan10', from_interface_type: 'vlan' },
  ], hiddenLinks: [{ key: 'cable:19@ether7|4@ether5' }] });
  assert.equal(map.edges.length, 2);
  assert.deepEqual(map.edges[0].folded, ['vlan10']);
  assert.equal(map.edges[1].role, 'blocked');
  assert.equal(map.nodes.find(n => n.id === '4').parent, undefined);
});

test('manual cloud and external overrides are projected without notes, credentials or client lists', () => {
  const network = networkOf({
    links: [...cables, {id: -123, from_device_id: 82, external_id: 'ext-u', from_interface: 'WAN',
      link_type: 'ospf', link_state: 'down'}],
    externalNodes: [{ id:'ext-u', name:'Original', address:'192.0.2.1', description:'private' }],
    neighbourOverrides: { 'ext-u': { name:'Upstream', kind:'router' } },
    nodes: [{ id:7, name:'ISP', kind:'cloud', notes:'private' }],
    handLinks: [{ a:{kind:'node',ref:7}, b:{kind:'external',ref:'ext-u'}, aPort:'A', bPort:'B', label:'Fiber' }],
    clients: [{name:'private', deviceId:82}], waysUp: [...waysUp, {deviceId:82, viaLinkId:-123}],
  });
  const external = network.nodes.find(n => n.id === 'ext-u');
  assert.deepEqual([external.name, external.type, external.ip, external.parent, external.device],
    ['Upstream', 'router', '192.0.2.1', 'node-7', undefined]);
  assert.equal(network.nodes.find(n => n.id === '82').parent, 'ext-u');
  assert.equal(network.nodes.find(n => n.id === 'node-7').kind, 'manual');
  assert.equal(network.edges.find(e => e.kind === 'hand').label, 'A ↔ B · Fiber');
  assert.equal(network.edges.find(e => e.target === 'ext-u' && e.source === '82').down, true);
  assert.doesNotMatch(JSON.stringify(network), /private|not-for-ui|Original/);
});

test('keeps discovery and OSPF IDs while excluding malformed or conflicting external identities', () => {
  const ids = ['ext-m001122334455', 'ext-a19202182', 'ext-iospa82', 'ext-ospf1010101'];
  const map = networkOf({
    externalNodes: [...ids, '19', 'node-8', 'ext-', 'ext-<b>', '__proto__', ['ext-fake']]
      .map(id => ({ id, name:'Peer' })),
    links: ids.map((external_id, i) => ({ external_id, from_device_id: 82, from_interface: 'ether' + i })),
  });
  assert.deepEqual(map.nodes.filter(n => n.kind === 'external').map(n => n.id), ids);
  assert.deepEqual(map.edges.map(e => e.target), ids);
});

test('groups anonymous LLDP hosts, retains isolated inventory and keeps malformed topology optional', () => {
  const hosts = [{id:'ext-a',host:true}, {id:'ext-b',host:true}];
  const grouped = networkOf({
    externalNodes: hosts, links: hosts.map(h => ({ from_device_id: 19, external_id: h.id })),
    nodes: [null, { id: '__proto__' }], handLinks: [{ a: null, b: null }], bridges: [false],
    neighbourOverrides: { constructor: { name: 'hidden' } }, stpDomains: [{rootBridgeId: 5}],
  });
  const chip = grouped.nodes.find(n => n.kind === 'clientGroup');
  assert.equal(chip.count, 2);
  assert.equal(chip.parent, '19');
  const isolated = networkOf({ links: [
    {from_device_id: null, to_device_id: 19}, {from_device_id: 82, to_device_id: 82},
    {from_device_id: 4, to_device_id: 9999},
  ] });
  assert.equal(isolated.nodes.length, 3);
  assert.equal(isolated.edges.length, 0);
  assert.equal(new Set(isolated.nodes.map(n => [n.x,n.y].join(','))).size, 3);
  for (const topology of [null, {}, { links: [null] }, { links: [{from_device_id: '82'}] }]) {
    const view = model.snapshot({ devices, topology });
    assert.deepEqual(view.network, { nodes: [], edges: [] });
    assert.ok(view.unavailable.includes('topology'));
    assert.equal(view.devices.length, 2);
  }
});

test('stale maps follow the inventory and cannot retain removed branches or resurrect denied data', () => {
  const initial = model.snapshot({ devices: inventory, topology: {
    links: [...cables, {from_device_id:19, external_id:'ext-x'}], waysUp,
    externalNodes: [{id:'ext-x', name:'External'}],
  } });
  const stale = model.overview({ devices: [{...ap, name:'New name'}, router, core] }, initial);
  checkNetwork(stale);
  assert.ok(stale.stale.includes('topology'));
  assert.equal(stale.network.nodes.find(n => n.id === '4').name, 'New name');
  assert.equal(stale.network.nodes.find(n => n.id === '4').device, stale.devices[0]);
  assert.equal(stale.network.nodes.find(n => n.id === '4').parent, '19');
  const reduced = model.overview({ devices }, stale);
  checkNetwork(reduced);
  assert.deepEqual(reduced.network.nodes.map(n => n.id).sort(), ['4', '82']);
  assert.deepEqual(reduced.network.edges, []);
  assert.equal(initial.network.nodes.find(n => n.id === '4').name, ap.name);
  const denied = model.overview({ devices, topology: {links: cables} }, reduced, new Set(['topology']));
  for (const view of [denied, model.overview({ devices }, denied)]) {
    assert.deepEqual(view.network, { nodes: [], edges: [] });
    assert.ok(view.unavailable.includes('topology'));
  }
  const recovered = model.overview({ devices, topology: {links:[]} }, denied);
  assert.equal(recovered.network.nodes.length, 2);
  assert.ok(!recovered.stale.includes('topology'));
});

test('traffic keeps complete RX/TX pairs in chronological order, in decimal Mbps', () => {
  const earlier = '2026-03-16T13:34:55.125000000+01:00';
  const point = { time, rx_bps: 500000, tx_bps: 1250000 };
  assert.deepEqual(model.traffic({ interfaces: [
    { name: '__proto__', points: [point, { ...point, time: earlier, tx_bps: 0 }] },
    { name: 'empty', points: [null, { time, rx_bps: 1 }, { ...point, tx_bps: -1 }, { ...point, time: '0' },
      { ...point, rx_bps: null }, { ...point, time: '2026-02-31T12:34:00Z' }, { ...point, tx_bps: '0' }] },
  ] }), [{ name: '__proto__', points: [[0.5, 0, Date.parse(time) - 875], [0.5, 1.25, Date.parse(time)]] }]);
});

test('fuzz: malformed optional API fields cannot create measurements by coercion', () => {
  const arbitrary = fc.oneof(fc.jsonValue(), fc.constantFrom(null, '0', false, 0, 31, 101));
  fc.assert(fc.property(arbitrary, arbitrary, (x, y) => {
    const view = model.snapshot({
      devices, clients: { clients: x, total: y }, events: x, backups: y, topology: { links: x },
      resources: { devices: { 82: { cpu_load: x, memory_used: y, memory_total: 100 } } },
    });
    const percent = n => Number.isFinite(n) && n >= 0 && n <= 100;
    assert.equal(view.devices[0].cpu, percent(x) ? x : null);
    assert.equal(view.devices[0].ram, percent(y) ? Math.round(y / 100 * 100) : null);
    const payload = { interfaces: [{ name: 'ether1', points: [{ time, rx_bps: x, tx_bps: y }] }] };
    const valid = [x, y].every(n => Number.isFinite(n) && n >= 0);
    assert.equal(model.traffic(payload).length, valid ? 1 : 0);
  }), {
    numRuns: Number(process.env.FUZZ_RUNS) || 300,
    ...(process.env.FUZZ_SEED && { seed: Number(process.env.FUZZ_SEED) }),
  });
});
