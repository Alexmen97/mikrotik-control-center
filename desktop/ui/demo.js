// Simulated site, shared by every desktop window. No requests to the server or routers.
const site = (() => {
  const devices = [
    // Name, hardware, model, last octet, CPU, RAM, uptime, parent, client count.
    ['Gateway',       'router', 'RB5009UG+S+IN',    1, 18, 32, '42g 6h',  null, 0],
    ['Core Switch',   'switch', 'CRS326-24G-2S+RM', 2,  7, 24, '31g 14h', 0,    8],
    ['AP Office',     'ap',     'cAP ax',          10, 12, 35, '18g 9h',  1,   12],
    ['AP Studio',     'wifi',   'hAP ax³',         11, 23, 41, '12g 3h',  1,    8],
    ['Office Switch', 'switch', 'CRS326-24G-2S+RM', 3,  8, 25, '31g 12h', 1,    5],
    ['Studio Switch', 'switch', 'CRS326-24G-2S+RM', 4,  6, 19, '15g 7h',  1,    3],
    ['AP Guest',      'ap',     'cAP ax',          12,  9, 33, '10g 1h',  4,    5],
    ['AP Lounge',     'ap',     'cAP ax',          13, 16, 29, '18g 5h',  5,    7],
  ].map(([name, type, model, octet, cpu, ram, uptime, parent, count], id) => ({
    id, name, type, model, cpu, ram, parent, count,
    get uptime() { return uptime.replace('g', tr('g', 'd')); },
    ip: `192.168.88.${octet}`, wifi: ['ap', 'wifi'].includes(type),
  }));

  const kinds = [
    ['MacBook Pro', 'laptop'], ['iPhone', 'smartphone'], ['iMac', 'monitor'],
    ['ThinkPad', 'laptop'], ['Pixel', 'smartphone'], ['iPad', 'smartphone'],
  ];
  const clients = [];
  for (const device of devices) {
    for (let i = 0; i < device.count; i++) {
      const n = clients.length;
      const [name, icon] = device.wifi ? kinds[n % kinds.length]
        : [['Workstation', 'monitor'], ['Stampante', 'printer'], ['NAS', 'server']][n % 3];
      clients.push({
        id: n, icon,
        get name() { return `${icon === 'printer' ? tr('Stampante', 'Printer') : name} ${String(n + 1).padStart(2, '0')}`; },
        ip: `192.168.88.${100 + n}`, device,
        get link() { return device.wifi ? (i % 3 ? '5 GHz' : tr('2,4 GHz', '2.4 GHz')) : 'Ethernet'; },
      });
    }
  }

  // One new reading every three seconds. Keep completed buckets stable instead
  // of regenerating the entire history whenever a new reading arrives.
  function traffic(hours, tick) {
    const profile = [126, 142, 113, 154, 150, 233, 180, 203, 121, 90, 106, 175,
      145, 210, 301, 253, 282, 169, 207, 135, 176, 128, 132, 246, 208, 291, 244,
      342, 287, 207, 245, 186, 219, 138, 182, 180, 256, 199, 224, 278, 248];
    const ticksPerBucket = hours * 3600 / (3 * 80);
    return Array.from({ length: 81 }, (_, index) => {
      const bucket = index + Math.floor(tick / ticksPerBucket);
      const i = Math.min(bucket, 80);
      const phaseTick = index === 80 ? tick : Math.max(0, bucket - 80) * ticksPerBucket;
      const k = i / 2;
      const phase = Math.log(hours) * (80 - i) / 30;
      const base = (profile[Math.floor(k)] + profile[Math.ceil(k)]) / 2;
      const jitter = Math.sin(i * 7.8 + phase + phaseTick) * 23 + Math.sin(i * 3.13 + phaseTick) * 11;
      const down = base + jitter + Math.sin(phase * 2) * 26;
      const up = base * .23 + 13 * Math.sin(i * .83 + phase) + jitter * .32 + 11;
      return [down, up];
    });
  }

  return {
    devices, clients, traffic,
    get events() {
      return [
        [2, 'wifi', tr('Client connesso', 'Client connected'), 2, 'MacBook Pro 13 · 5 GHz'],
        [11, 'circle-check', tr('Backup completato', 'Backup completed'), 0, tr('Backup pianificato', 'Scheduled backup')],
        [19, 'ethernet-port', tr('Collegamento attivo', 'Link up'), 1, 'ether2 · 1 Gbit/s, full duplex'],
        [45, 'refresh-cw', tr('Configurazione sincronizzata', 'Configuration synced'), 3, tr('Nessuna variazione', 'No changes')],
        [72, 'shield-check', tr('Accesso alla console', 'Console sign-in'), 0, tr('Sessione locale', 'Local session')],
        [96, 'circle-check', tr('Backup completato', 'Backup completed'), 2, tr('Backup pianificato', 'Scheduled backup')],
      ];
    },
  };
})();
