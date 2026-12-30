'use strict';

// Project the read-only API responses onto the fields used by the desktop UI.
// Text stays plain here. Renderers must escape it at the HTML boundary.
const model = (() => {
  const missing = '—';
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const hasText = value => typeof value === 'string' && value.trim() !== '';
  const text = value => hasText(value) ? value : missing;
  const nonNegative = n => Number.isFinite(n) && n >= 0;
  const validId = n => Number.isSafeInteger(n) && n > 0;
  // Keep the snapshot independent of the current UI language. A language
  // change can then reformat it without another call to the server.
  const locale = () => typeof i18n === 'undefined' ? 'it-IT' : i18n.locale;
  const clocks = new Map(['it-IT', 'en-GB'].map(lang => [lang, new Intl.DateTimeFormat(lang, {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })]));

  // PostgreSQL and InfluxDB send timestamps with an explicit zone. Avoid the
  // implementation-specific Date.parse fallbacks (e.g. "0" as January 2000).
  function timestamp(value) {
    if (typeof value !== 'string' ||
        !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(?:Z|[+-]\d\d:\d\d)$/.test(value)) return NaN;
    const [year, month, day] = value.slice(0, 10).split('-').map(Number);
    if (day > new Date(Date.UTC(year, month, 0)).getUTCDate()) return NaN;
    return Date.parse(value);
  }

  function dateTime(ms) {
    return Number.isFinite(ms) ? clocks.get(locale()).format(ms) : missing;
  }

  function uptime(seconds) {
    if (!nonNegative(seconds)) return missing;
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    const day = locale() === 'en-GB' ? 'd' : 'g';
    return hours < 24 ? `${hours}h ${minutes % 60}m` : `${Math.floor(hours / 24)}${day} ${hours % 24}h`;
  }

  function size(bytes) {
    if (!Number.isSafeInteger(bytes) || bytes < 0) return missing;
    const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'];
    let i = 0;
    while (bytes >= 1024) { bytes /= 1024; i++; }
    return bytes.toLocaleString(locale(), { maximumFractionDigits: 1 }) + ' ' + units[i];
  }

  const deviceTypes = new Map([
    ['router', 'router'], ['switch', 'switch'], ['wireless_ap', 'ap'], ['wisp', 'wifi'], ['other', 'other'],
  ]);
  const clientIcons = new Map([
    ['phone', 'smartphone'], ['computer', 'laptop'], ['printer', 'printer'], ['server', 'server'],
  ]);

  // Keep the web console's automatic hierarchy, without its manually saved
  // positions. Only inventory devices may become interactive desktop rows.
  function topologyNetwork(topology, byId) {
    const graph = typeof module !== 'undefined' ? require('./topology-graph.js') : webTopology;
    const list = key => Array.isArray(topology[key]) ? topology[key].filter(record) : [];
    const string = value => hasText(value) ? value : null;
    // Discovery derives these IDs from a MAC, address, identity or OSPF peer.
    const externalId = id => typeof id === 'string' && /^ext-[A-Za-z0-9]+$/.test(id);
    const devices = [...byId.values()].map(d => ({ id: d.serverId, name: d.name, device_type: d.type }));
    const manual = new Map();
    for (const n of list('nodes')) {
      if (validId(n.id)) manual.set(n.id, {
        id: n.id, name: text(n.name), kind: string(n.kind), address: string(n.address),
      });
    }
    const external = new Map();
    for (const n of list('externalNodes')) {
      if (externalId(n.id)) external.set(n.id, {
        id: n.id, name: string(n.name), address: string(n.address), mac: string(n.mac), host: n.host === true,
      });
    }
    const neighbourOverrides = Object.create(null);
    if (record(topology.neighbourOverrides)) {
      for (const [id, o] of Object.entries(topology.neighbourOverrides)) {
        if (externalId(id) && record(o) && (hasText(o.name) || hasText(o.kind))) {
          neighbourOverrides[id] = { name: string(o.name), kind: string(o.kind) };
        }
      }
    }

    // Link IDs resolve the far end of an uplink. Older responses can omit
    // them, and STP and OSPF already use negative IDs on the server.
    const reserved = new Set(topology.links.map(l => l.id));
    const used = new Set();
    let synthetic = Number.MIN_SAFE_INTEGER;
    function linkId(id) {
      if (Number.isSafeInteger(id) && !used.has(id)) { used.add(id); return id; }
      while (reserved.has(synthetic)) synthetic++;
      return synthetic++;
    }
    const links = topology.links.filter(l => byId.has(l.from_device_id) &&
      l.from_device_id !== l.to_device_id && (l.to_device_id == null || byId.has(l.to_device_id))).map(l => ({
      id: linkId(l.id), from_device_id: l.from_device_id, to_device_id: l.to_device_id,
      from_interface: string(l.from_interface), to_interface: string(l.to_interface),
      from_interface_type: string(l.from_interface_type), from_interface_bond: string(l.from_interface_bond),
      stp_role: string(l.stp_role), link_type: string(l.link_type), link_state: string(l.link_state),
      external_id: externalId(l.external_id) ? l.external_id : null,
      neighbor_address: string(l.neighbor_address), neighbor_identity: string(l.neighbor_identity),
      neighbor_mac: string(l.neighbor_mac),
    }));
    function endpoint(end) {
      if (!record(end)) return null;
      const { kind, ref } = end;
      if ((kind === 'device' && byId.has(ref)) || (kind === 'node' && manual.has(ref))) return { kind, ref };
      if (kind === 'external' && externalId(ref) && ref.length <= 154) return { kind, ref, name: string(end.name) };
      return null;
    }
    const handLinks = [];
    for (const l of list('handLinks')) {
      const a = endpoint(l.a), b = endpoint(l.b);
      if (a && b && (a.kind !== b.kind || a.ref !== b.ref)) handLinks.push({
        id: linkId(l.id), a, b, label: string(l.label), aPort: string(l.aPort), bPort: string(l.bPort),
      });
    }
    const uplinks = key => list(key).filter(u => byId.has(u.deviceId)).map(u => ({
      deviceId: u.deviceId, confidence: string(u.confidence),
      upstreamDeviceId: byId.has(u.upstreamDeviceId) ? u.upstreamDeviceId : null,
      viaLinkId: Number.isSafeInteger(u.viaLinkId) ? u.viaLinkId : null,
    }));
    const waysUp = uplinks('waysUp'), upstreams = uplinks('upstreams');
    const bridges = list('bridges').filter(b => byId.has(b.device_id)).map(b => ({
      device_id: b.device_id, root_bridge: b.root_bridge === true,
      bridge_id: string(b.bridge_id), root_bridge_id: string(b.root_bridge_id),
    }));

    // The web layout visits neighbours in input order. In a triangle, seeing
    // a shortcut after the real parent was queued can flatten the branch.
    // Visit shortcuts first, keeping parallel cables in their original order.
    const parents = new Map(waysUp.filter(w => w.upstreamDeviceId).map(w => [w.deviceId, w.upstreamDeviceId]));
    if (parents.size) {
      const priority = l => Number(parents.get(l.from_device_id) === l.to_device_id ||
        parents.get(l.to_device_id) === l.from_device_id);
      const managed = links.filter(l => l.to_device_id).sort((a, b) => priority(a) - priority(b));
      let index = 0;
      for (let i = 0; i < links.length; i++) if (links[i].to_device_id) links[i] = managed[index++];
    }
    // With no hierarchy the web engine breaks equal-degree ties by input order.
    if (!waysUp.length && !bridges.length && !upstreams.length) {
      const tier = d => d.device_type === 'router' ? 0 : d.device_type === 'switch' ? 1 : 2;
      devices.sort((a, b) => tier(a) - tier(b));
    }
    const result = graph.buildTopologyGraph({
      devices, links, nodes: [...manual.values()], handLinks, externalNodes: [...external.values()],
      neighbourOverrides, hidden: new Set(list('hiddenLinks').map(h => h.key).filter(hasText)),
      waysUp, upstreams, bridges,
      stpDomains: list('stpDomains').filter(s => hasText(s.rootBridgeId)).map(s => ({
        rootBridgeId: s.rootBridgeId, guessedName: string(s.guessedName),
      })),
      clients: null, expandedClients: new Set(),
    });
    const nodes = result.nodes.map(({ id, kind, data, parent, x, y }) => {
      const device = kind === 'device' ? byId.get(data.id) : null;
      const hardware = data.overrideKind ?? data.kind;
      const type = device?.type ?? (['router','switch','ap','wifi'].includes(hardware) ? hardware : 'other');
      return {
        id, kind, x, y, type, name: device?.name ?? text(data.name), ip: device?.ip ?? text(data.address),
        ...(parent && { parent }), ...(device && { device }), ...(data.gateway && { gateway: true }),
        ...(kind === 'clientGroup' && { count: data.count }),
      };
    });
    const edges = result.edges.map(({ source, target, kind, label, folded, role, logical, down }) => ({
      source, target, kind, ...(label && { label }), ...(folded && { folded }),
      ...(role && { role }), ...(logical && { logical }), ...(down && { down }),
    }));
    return { nodes, edges };
  }

  function snapshot(data) {
    if (!Array.isArray(data?.devices)) {
      throw new TypeError(locale() === 'en-GB' ? 'Invalid device list.' : 'Elenco dispositivi non valido.');
    }
    const unavailable = [];
    function rows(section, list, valid) {
      if (Array.isArray(list) && list.every(row => record(row) && valid(row))) return list;
      unavailable.push(section);
      return [];
    }

    const readings = data.resources?.devices;
    const hasResources = record(readings) && Object.entries(readings).every(([key, r]) =>
      /^[1-9]\d*$/.test(key) && record(r) && ('cpu_load' in r || 'memory_used' in r));
    if (!hasResources) unavailable.push('resources');

    // Both endpoints normally use devices.device_type. A reduced inventory
    // may omit it. Only supplement a known ID, never import extra devices.
    const topologyTypes = new Map();
    if (Array.isArray(data.topology?.links) && Array.isArray(data.topology.devices)) {
      for (const d of data.topology.devices) {
        if (validId(d?.id) && deviceTypes.has(d.device_type)) {
          topologyTypes.set(d.id, topologyTypes.has(d.id) ? null : deviceTypes.get(d.device_type));
        }
      }
    }

    const now = Date.now();
    const byId = new Map();
    const devices = data.devices.map((d, id) => {
      if (!record(d) || !validId(d.id) || byId.has(d.id)) {
        throw new TypeError(locale() === 'en-GB' ? 'Missing, invalid or duplicate device ID.' :
          'Identificativo dispositivo mancante, non valido o duplicato.');
      }
      const { cpu_load: cpu, memory_used: used, memory_total: total } = hasResources ? readings[d.id] ?? {} : {};
      const type = deviceTypes.get(d.device_type) ?? topologyTypes.get(d.id) ?? 'other';
      const seconds = d.status === 'online' ? Math.floor((now - timestamp(d.boot_at)) / 1000) : NaN;
      const device = {
        id, serverId: d.id, name: text(d.name), type, model: text(d.model), ip: text(d.ip_address),
        cpu: nonNegative(cpu) && cpu <= 100 ? cpu : null,
        ram: nonNegative(used) && Number.isFinite(total) && total > 0 && used <= total
          ? Math.round(used / total * 100) : null,
        get uptime() { return uptime(seconds); },
        ros: text(d.ros_version),
        status: ['online', 'offline'].includes(d.status) ? d.status : 'unknown',
        // Same radio roles as frontend/src/utils/wireless.ts (a controller alone has no radio).
        wifi: type === 'ap' || type === 'wifi' || ['standalone', 'cap', 'controller_cap'].includes(d.wifi_role),
        count: 0,
      };
      byId.set(d.id, device);
      return device;
    });

    // The total covers the full active client list, per-device counts only this page.
    const total = data.clients?.total;
    const list = data.clients?.clients;
    const clientRows = rows('clients',
      Number.isSafeInteger(total) && Array.isArray(list) && total >= list.length ? list : null,
      c => hasText(c.mac_address) && (!('active' in c) || c.active === true));
    const clientTotal = unavailable.includes('clients') ? null : total;
    const clients = clientRows.map((c, id) => {
      const device = byId.get(c.device_id) ?? null;
      if (device) device.count++;
      const wifi = c.client_type === 'wireless';
      const medium = wifi ? 'Wi-Fi' : c.client_type === 'wired' ? 'Ethernet' : '';
      const detail = wifi && hasText(c.ssid) ? c.ssid : c.interface_name;
      return {
        id, name: [c.custom_name, c.hostname, c.mac_address].find(hasText),
        ip: text(c.ip_address), mac: c.mac_address, device,
        link: text([medium, detail].filter(hasText).join(' · ')),
        wifi, icon: clientIcons.get(c.device_category) ?? 'monitor',
      };
    });
    const events = rows('events', data.events?.events, e => typeof e.message === 'string').map(e => {
      const ms = timestamp(e.event_time);
      return {
        device: byId.get(e.device_id) ?? null, get time() { return dateTime(ms); },
        severity: text(e.severity), message: text(e.message), topic: text(e.topic),
      };
    });
    const backups = rows('backups', data.backups, b => hasText(b.filename)).map(b => {
      const ms = timestamp(b.created_at);
      const bytes = b.size_bytes;
      return {
        device: byId.get(b.device_id) ?? null, get time() { return dateTime(ms); },
        get size() { return size(bytes); }, type: text(b.backup_type), filename: b.filename,
      };
    });

    // Keep the original per-port list alongside the automatically laid out map.
    const links = [];
    let network = { nodes: [], edges: [] };
    const cables = rows('topology', data.topology?.links, l =>
      ('from_device_id' in l || 'to_device_id' in l) && (l.from_device_id == null || validId(l.from_device_id))
      && (l.to_device_id == null || validId(l.to_device_id)));
    if (!unavailable.includes('topology')) {
      try {
        network = topologyNetwork(data.topology, byId);
        for (const l of cables) {
          const from = byId.get(l.from_device_id);
          const to = byId.get(l.to_device_id);
          if (from && to && from !== to) {
            links.push({ from, to, fromPort: text(l.from_interface), toPort: text(l.to_interface) });
          }
        }
      } catch {
        unavailable.push('topology');
      }
    }
    return { devices, clients, clientTotal, events, backups, links, network, unavailable };
  }

  function staleNetwork(previous, lookup, inventory) {
    const nodes = [];
    for (const n of previous.nodes) {
      if (!n.device) nodes.push({ ...n });
      else {
        const device = lookup(n.device);
        if (!device) continue;
        if (!deviceTypes.has(inventory[device.id].device_type)) {
          // A reduced inventory still needs the type supplied by the last map.
          device.type = n.type;
          if (n.type === 'ap' || n.type === 'wifi') device.wifi = true;
        }
        nodes.push({ ...n, device, type: device.type, name: device.name, ip: device.ip });
      }
    }
    if (nodes.length === previous.nodes.length) return { nodes, edges: previous.edges };
    const adjacent = new Map(nodes.map(n => [n.id, []]));
    for (const {source, target} of previous.edges) {
      if (!adjacent.has(source) || !adjacent.has(target)) continue;
      adjacent.get(source).push(target);
      adjacent.get(target).push(source);
    }
    // If device scope shrank, do not keep an old external branch that is
    // no longer connected to anything in the visible inventory.
    const keep = new Set(nodes.filter(n => n.device).map(n => n.id));
    for (const id of keep) for (const other of adjacent.get(id)) keep.add(other);
    for (const n of nodes) if (!keep.has(n.parent)) delete n.parent;
    return {
      nodes: nodes.filter(n => keep.has(n.id)),
      edges: previous.edges.filter(e => keep.has(e.source) && keep.has(e.target)),
    };
  }

  // Only keep projected display data. Rejoin it by stable device ID because
  // the server may reorder the inventory, changing all local row indices.
  function overview(data, previous, denied = new Set()) {
    const next = snapshot({ ...data, backups: [], topology: denied.has('topology') ? null : data?.topology });
    const byId = new Map(next.devices.map(d => [d.serverId, d]));
    const lookup = d => byId.get(d?.serverId) ?? null;
    function rejoin(row) {
      // Preserve the localised time and size getters, without retaining old devices.
      const copy = Object.defineProperties({}, Object.getOwnPropertyDescriptors(row));
      copy.device = lookup(row.device);
      return copy;
    }

    next.backups = previous.backups.map(rejoin);
    if (previous.unavailable.includes('backups')) next.unavailable.push('backups');
    const stale = [];
    for (const key of next.unavailable) {
      if (key === 'backups' || denied.has(key) || previous.unavailable.includes(key)) continue;
      if (key === 'resources') {
        for (const old of previous.devices) {
          const current = lookup(old);
          if (current) { current.cpu = old.cpu; current.ram = old.ram; }
        }
      } else if (key === 'clients') {
        // A fleet total can no longer be trusted if its scope has shrunk.
        if (previous.devices.some(d => !lookup(d))) continue;
        next.clientTotal = previous.clientTotal;
        next.clients = previous.clients.map(rejoin);
        for (const c of next.clients) if (c.device) c.device.count++;
      } else if (key === 'events') {
        next.events = previous.events.filter(e => !e.device || lookup(e.device)).map(rejoin);
      } else if (key === 'topology') {
        next.links = previous.links.map(l => ({ ...l, from: lookup(l.from), to: lookup(l.to) }))
          .filter(l => l.from && l.to);
        next.network = staleNetwork(previous.network, lookup, data.devices);
      }
      stale.push(key);
    }
    next.stale = stale;
    next.unavailable = next.unavailable.filter(key => !stale.includes(key));
    return next;
  }

  function traffic(payload) {
    const series = [];
    if (!Array.isArray(payload?.interfaces)) return series;
    for (const iface of payload.interfaces) {
      if (!hasText(iface?.name) || !Array.isArray(iface.points)) continue;
      const points = [];
      for (const p of iface.points) {
        if (!nonNegative(p?.rx_bps) || !nonNegative(p.tx_bps)) continue;
        const ms = timestamp(p.time);
        if (Number.isFinite(ms)) points.push([p.rx_bps / 1e6, p.tx_bps / 1e6, ms]);
      }
      if (points.length) series.push({ name: iface.name, points: points.sort((a, b) => a[2] - b[2]) });
    }
    return series;
  }

  return { snapshot, overview, traffic };
})();

if (typeof module !== 'undefined') module.exports = model;
