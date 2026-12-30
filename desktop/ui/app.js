'use strict';

const $ = selector => document.querySelector(selector);
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const hardware = type => type === 'other' ? icon('server') :
  `<svg class="device" aria-hidden="true" viewBox="0 0 96 64"><use href="#hw-${type}"/></svg>`;
const escapeText = value => String(value ?? '—').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const online = '<span class="online"><span class="dot"></span>Online</span>';
function statusOf(d) {
  if (!account || d.status === 'online') return online;
  return d.status === 'offline' ? '<span class="offline">Offline</span>' : `<span>${tr('Ignoto', 'Unknown')}</span>`;
}
let account = null;
let snapshot;
let devices = [], clients = [], wifi = [];
let series = [], trafficId, seriesIndex = 0, preferredPort;
let trafficTimer, trafficFlight, trafficQueued = false, trafficRevision = 0;
let trafficFailures = 0, trafficChecked, demoTick = 0;
let overviewTimer, overviewFlight, overviewDue = 0, overviewRevision = 0;
const pollMs = 10_000, demoMs = 3_000;
let trafficHint = () => '';
let refreshFailed = false;
let themeSaveFailed = false;
const missing = key => snapshot.unavailable?.includes(key);
const empty = text => `<p class="empty">${text}</p>`;
const pages = {
  overview: { label: () => tr('Panoramica', 'Overview'), image: 'layout-dashboard', view: overview },
  topology: { label: () => tr('Topologia', 'Topology'), image: 'network', view: () => topology(true) },
  traffic: { label: () => tr('Traffico', 'Traffic'), image: 'activity', view: () => chart(true) },
  events: { label: () => tr('Eventi', 'Events'), image: 'bell', view: eventLog },
  devices: { label: () => tr('Dispositivi', 'Devices'), image: 'router', view: () => deviceTable(devices) },
  clients: { label: () => tr('Client', 'Clients'), image: 'users-round', view: () => clientTable(clients) },
  wifi: { label: () => 'Wi-Fi', image: 'wifi', view: wireless },
  backups: { label: () => tr('Backup', 'Backups'), image: 'archive', view: backups },
  settings: { label: () => tr('Impostazioni', 'Settings'), image: 'settings', view: settings },
};

let page = 'overview';
let hours = 1;
let tick = 0;
let updated = new Date();
let unread = 2;
const main = $('main');
const modal = $('dialog');
const search = $('input[type=search]');
const results = $('#results');
const frame = $('#window');
const latency = () => [12, 14, 11, 13][tick % 4];
const cpuLoad = d => account ? d.cpu : Math.max(0, Math.min(100, d.cpu + [0, 3, -2, 1][tick % 4]));
const speed = n => {
  if (n > 0 && n < 0.001) return tr('<0,001', '<0.001');
  return n.toFixed(n > 0 && n < 0.1 ? 3 : 1).replace('.', tr(',', '.'));
};
const time = date => date.toLocaleTimeString(i18n.locale, {hour:'2-digit', minute:'2-digit'});
const minutesAgo = minutes => `${minutes} ${tr('min fa', 'min ago')}`;

function navigation() {
  const groups = [
    [tr('Monitoraggio', 'Monitoring'), ['overview','topology','traffic','events']],
    [tr('Rete', 'Network'), ['devices','clients','wifi']],
    [tr('Gestione', 'Management'), ['backups']],
  ];
  $('nav').innerHTML = groups.map(([title, ids]) => `<h2>${title}</h2>${ids.map(id => {
    const {label, image} = pages[id];
    const badge = id === 'events' && unread ? `<span class="count">${unread}</span>` : '';
    return `<button class="nav-item" data-page="${id}">${icon(image)}${label()}${badge}</button>`;
  }).join('')}`).join('');
  // Only the sidebar needs separate moving parts. Keep the shared SVG symbols
  // as the single source of artwork, including the two persistent footer icons.
  for (const use of document.querySelectorAll('#sidebar :is(.nav-item, #demo) .icon > use')) {
    const symbol = document.getElementById(use.getAttribute('href').slice(1));
    const svg = use.parentNode;
    svg.setAttribute('viewBox', symbol.getAttribute('viewBox'));
    svg.setAttribute('aria-hidden', 'true');
    svg.replaceChildren(...symbol.cloneNode(true).children);
  }
  $('#alerts').classList.toggle('unread', !!unread);
  for (const button of $('#sidebar').querySelectorAll('[data-page]')) {
    if (button.dataset.page === page) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
}

function updateTimestamp() {
  $('#timestamp').textContent = tr('Aggiornato ', 'Updated ') + updated.toLocaleTimeString(i18n.locale);
}

// A language change or marking events as read should not replay a page entrance.
function render(motion = '') {
  navigation();
  $('#session-name').textContent = account?.user.username ?? tr('Modalità demo', 'Demo mode');
  $('#refresh').title = account ? tr('Aggiorna dati', 'Refresh data') : tr('Aggiorna dati demo', 'Refresh demo data');
  $('#refresh').setAttribute('aria-label', $('#refresh').title);
  updateTimestamp();
  $('#toast').textContent = account ? tr('Dati aggiornati', 'Data refreshed') : tr('Dati demo aggiornati', 'Demo data refreshed');
  $('h1').textContent = pages[page].label();
  main.dataset.motion = motion;
  main.innerHTML = pages[page].view();
  networkMap.mount();
  if (motion) $('.plot')?.classList.add('tracing');
  revealRows(motion);
}

function notice(text = '') {
  $('#notice').textContent = text;
  $('#notice').hidden = !text;
}

function clearDisplay() {
  stopOverview();
  overviewFlight = null;
  activeDetails = null;
  stopTraffic();
  trafficFlight = null;
  trafficChecked = null;
  trafficFailures = 0;
  hideResults();
  modal.close();
  modal.replaceChildren();
  results.replaceChildren();
  main.replaceChildren();
  networkMap.mount();
  $('#session-name').textContent = '';
  $('#refresh').disabled = false;
  $('#toast').classList.remove('visible');
  frame.hidden = true;
  account = snapshot = trafficId = null;
  preferredPort = null;
  devices = clients = wifi = series = samples = [];
  notice();
}

function enterApp(user, state) {
  $('#welcome').hidden = true;
  frame.hidden = false;
  frame.classList.remove('collapsed');
  $('#sidebar').inert = false;
  account = user;
  page = 'overview';
  hours = 1;
  tick = 0;
  demoTick = 0;
  unread = account ? 0 : 2;
  main.scrollTop = 0;
  setSnapshot(state, 'enter');
}

function renderNotice() {
  main.toggleAttribute('data-map-stale', refreshFailed || !!snapshot.stale?.includes('topology'));
  if (refreshFailed) {
    notice(tr('Aggiornamento non riuscito. Sono ancora visibili i dati delle ',
      'Refresh failed. Showing data from ') + time(updated) + '.');
    return;
  }
  const sections = {
    clients: tr('client', 'clients'), resources: tr('CPU e memoria', 'CPU and memory'),
    events: tr('eventi', 'events'), backups: tr('backup', 'backups'), topology: tr('topologia', 'topology'),
  };
  const messages = [];
  if (account?.saveFailed) messages.push(tr(
    'Accesso riuscito. Non è stato possibile aggiornare i dati salvati su questo computer.',
    'Signed in. Could not update the data saved on this computer.'));
  if (snapshot.unavailable?.length) {
    messages.push(tr('Dati non disponibili per ', 'Data unavailable for ') + snapshot.unavailable.map(k => sections[k]).join(', ') + '.');
  }
  if (snapshot.stale?.length) {
    messages.push(tr('Ultimi dati disponibili per ', 'Showing previous data for ') + snapshot.stale.map(k => sections[k]).join(', ') + '.');
  }
  if (snapshot.clientTotal > clients.length) messages.push(tr(
    `Mostrati ${clients.length} client su ${snapshot.clientTotal}. I dettagli si riferiscono alla selezione.`,
    `Showing ${clients.length} of ${snapshot.clientTotal} clients. Details cover the clients shown.`));
  notice(messages.join(' '));
}

function adoptSnapshot(state) {
  snapshot = state;
  devices = state.devices;
  clients = state.clients;
  wifi = clients.filter(c => account ? c.wifi : c.device.wifi);
  updated = new Date();
  refreshFailed = false;
  renderNotice();
}

function selectedTrafficDevice() {
  return devices.find(d => d.serverId === trafficId) ??
    devices.find(d => d.status === 'online' && d.type === 'router') ??
    devices.find(d => d.status === 'online') ?? devices[0];
}

function setSnapshot(state, motion = 'update') {
  adoptSnapshot(state);
  if (account) {
    const device = selectedTrafficDevice();
    if (trafficId !== device?.serverId || !series.length) resetTraffic(device?.serverId);
  } else {
    trafficChecked = updated;
  }
  hideResults();
  render(motion);
  startTraffic(true);
  overviewDue = Date.now() + pollMs;
  scheduleOverview();
}

function showsOverview() {
  return page === 'overview' && snapshot && !document.hidden && !frame.hidden;
}

function stopOverview() {
  clearTimeout(overviewTimer);
  overviewRevision++;
}

// Keep the last deadline across short trips to other pages. After a long
// absence refresh once on return, without queuing missed reads.
function scheduleOverview() {
  clearTimeout(overviewTimer);
  if (!showsOverview() || overviewFlight || $('#refresh').disabled) return;
  const remaining = overviewDue - Date.now();
  if (remaining > 0) overviewTimer = setTimeout(refreshOverview, remaining);
  else void refreshOverview();
}

async function refreshOverview() {
  if (!showsOverview() || overviewFlight || $('#refresh').disabled) return;
  const revision = overviewRevision;
  const pending = account ? session.snapshot(snapshot) : Promise.resolve(site);
  overviewFlight = pending;
  try {
    const state = await pending;
    if (revision !== overviewRevision || !showsOverview()) return;
    if (!account) tick++;
    updateOverview(state);
  } catch {
    if (revision === overviewRevision && showsOverview()) {
      refreshFailed = true;
      renderNotice();
    }
  } finally {
    if (overviewFlight === pending) {
      overviewFlight = null;
      if (revision === overviewRevision) overviewDue = Date.now() + pollMs;
      scheduleOverview();
    }
  }
}

function resetTraffic(deviceId) {
  if (trafficId !== deviceId) preferredPort = null;
  trafficId = deviceId;
  series = samples = [];
  seriesIndex = 0;
  trafficFailures = 0;
  trafficChecked = null;
  trafficHint = () => trafficId ? tr('Caricamento delle interfacce…', 'Loading interfaces…')
    : tr('Nessun dispositivo disponibile.', 'No devices available.');
}

function showsTraffic() {
  return !document.hidden && !frame.hidden && (page === 'overview' || page === 'traffic');
}

function stopTraffic() {
  clearTimeout(trafficTimer);
  trafficRevision++;
  trafficQueued = false;
}

// Schedule the next read only after the previous one settles. If the selection
// changes while a read is in flight, coalesce changes and discard the old reply.
function startTraffic(discover = false) {
  stopTraffic();
  if (!showsTraffic()) return;
  if (!account) {
    trafficTimer = setTimeout(advanceDemo, demoMs);
  } else if (trafficId) {
    if (trafficFlight) trafficQueued = { discover };
    else void readTraffic(discover);
  }
}

function advanceDemo() {
  if (!showsTraffic() || account) return;
  demoTick++;
  trafficChecked = new Date();
  updateChart();
  trafficTimer = setTimeout(advanceDemo, demoMs);
}

async function readTraffic(discover = false) {
  if (!showsTraffic() || !account || !trafficId) return;
  const revision = trafficRevision;
  const params = { deviceId: trafficId, range: hours === 168 ? '7d' : hours + 'h' };
  // The unfiltered endpoint ranks the busiest ports over the whole time range.
  // Reuse the displayed ports on subsequent reads to avoid repeating that query.
  const names = series.map(s => s.name);
  if (!discover && names.length && names.length <= 8 &&
      names.every(n => n.length <= 128 && n.trim() === n && !/[,\x00-\x1f\x7f-\x9f]/.test(n))) {
    params.ifaces = names;
  }
  trafficFlight = params;
  const response = await session.read('traffic', params);
  if (trafficFlight !== params) return; // Signed out or switched accounts.
  trafficFlight = null;
  if (trafficQueued) {
    const queued = trafficQueued;
    trafficQueued = false;
    return readTraffic(queued.discover);
  }
  if (revision !== trafficRevision || !showsTraffic()) return;

  const incoming = model.traffic(response);
  const previous = series[seriesIndex];
  const selected = previous?.name ?? preferredPort?.name;
  const next = incoming.findIndex(s => s.name === selected);
  // Never silently switch ports or replace a good graph with an empty frame
  // on a background failure. A manual discovery may legitimately change ports.
  const lostPort = previous && !discover && (next < 0 ||
    incoming[next].points.at(-1)[2] < previous.points.at(-1)[2]);
  if (!response || lostPort || (previous && !incoming.length)) {
    trafficFailures++;
    trafficHint = () => tr('Traffico non disponibile. Nuovo tentativo automatico.',
      'Traffic unavailable. Retrying automatically.');
  } else {
    series = incoming;
    seriesIndex = Math.max(0, next);
    trafficChecked = new Date();
    trafficFailures = 0;
    trafficHint = () => tr('Nessun campione per questo intervallo.', 'No samples in this time range.');
  }
  updateChart();
  const delay = Math.min(60_000, pollMs * 2 ** trafficFailures);
  trafficTimer = setTimeout(readTraffic, delay);
}

function syncPolling() {
  startTraffic();
  if (showsOverview()) scheduleOverview();
  else stopOverview();
}
document.addEventListener('visibilitychange', syncPolling);
window.addEventListener('pagehide', () => { stopTraffic(); stopOverview(); });
window.addEventListener('pageshow', event => { if (event.persisted) syncPolling(); });

function replaceChart() {
  $('.chart').outerHTML = chart(page === 'traffic');
  $('.plot')?.classList.add('tracing');
}

// Keep selects, focused buttons, the keyboard focus ring and any open probe
// intact. A poll with identical samples only changes the last check time.
function updateChart() {
  const container = $('.chart');
  if (!container) return;
  const old = samples;
  const next = chartSamples();
  const status = container.querySelector('.traffic-status');
  status.outerHTML = trafficStatus(next);
  if (account && series.length) {
    let ports = $('#interface');
    if (!ports) {
      ports = document.createElement('select');
      ports.id = 'interface';
      ports.setAttribute('aria-label', tr('Interfaccia', 'Interface'));
      container.querySelector('.sources').append(ports);
    }
    if (ports.options.length !== series.length || series.some((s, i) => s.name !== ports.options[i].text)) {
      ports.replaceChildren(...series.map((s, i) => new Option(s.name, String(i))));
    }
    ports.selectedIndex = seriesIndex;
  }
  if (account && old.length && old.length === next.length &&
      old.every((p, i) => p.every((value, j) => value === next[i][j]))) return;
  const fraction = container.querySelector('.probe:not([hidden])')?.dataset.fraction;
  samples = next;
  container.querySelector('.traffic-data').innerHTML = chartData(page === 'traffic');
  if (!old.length) $('.plot')?.classList.add('tracing');
  if (fraction != null && $('.probe')) showProbe($('.probe'), Number(fraction));
}

// Only the selected background moves. Labels, focus and hit targets stay put.
function segmentShift(button) {
  const previous = button.parentElement.querySelector('[aria-pressed=true]');
  return previous ? previous.offsetLeft - button.offsetLeft : 0;
}

function slideSelection(button, shift) {
  if (shift) button.style.setProperty('--shift', shift + 'px');
}

// Flatten only at turning points so the line passes through every sample.
function curve(points, step) {
  const slopes = points.map((y, i) => {
    const a = y - points[i - 1];
    const b = points[i + 1] - y;
    return a * b > 0 ? 2 * a * b / (a + b) : 0;
  });
  return points.map((y, i) => {
    const x = step * i;
    if (!i) return `M0 ${y}`;
    const from = points[i-1] + slopes[i-1] / 3;
    const to = y - slopes[i] / 3;
    return `C${x - 2*step/3} ${from} ${x - step/3} ${to} ${x} ${y}`;
  }).join(' ');
}

function spark(id, values) {
  const line = curve(values.map(y => 38 - y), 5);
  return `<svg class="spark" viewBox="0 0 90 40" aria-hidden="true">
    <defs><linearGradient id="${id}" x2="0" y2="1">
      <stop stop-color="currentColor" stop-opacity=".28"/><stop offset="1" stop-color="currentColor" stop-opacity=".02"/>
    </linearGradient></defs>
    <path d="${line} V40 H0 Z" fill="url(#${id})"/>
    <path d="${line}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}

function stats() {
  const items = account ? [
    ['devices','router','green',tr('Dispositivi online', 'Devices online'),devices.filter(d => d.status === 'online').length,'/ ' + devices.length,''],
    ['clients','users-round','blue',tr('Client connessi', 'Connected clients'),snapshot.clientTotal ?? '—','',''],
    ['wifi','wifi','violet',tr('Client Wi-Fi', 'Wi-Fi clients'),missing('clients') ? '—' : wifi.length,'',''],
    ['events','bell','orange',tr('Eventi recenti', 'Recent events'),missing('events') ? '—' : snapshot.events.length,'',''],
  ] : [
    ['devices','router','green',tr('Dispositivi online', 'Devices online'),devices.length,'/ ' + devices.length,
      `<span class="bars">${'<i></i>'.repeat(devices.length)}</span>`],
    ['clients','users-round','blue',tr('Client connessi', 'Connected clients'),clients.length,'',
      spark('s-clients',[7,12,10,17,14,18,24,17,12,15,13,21,27,19,24,21,26,32,28])],
    ['wifi','wifi','violet',tr('Client Wi-Fi', 'Wi-Fi clients'),wifi.length,'',
      spark('s-wifi',[11,8,12,19,23,14,17,12,15,11,17,25,20,19,14,24,28,21,25])],
    ['traffic','activity','orange',tr('Latenza WAN', 'WAN latency'),latency(),'ms',
      spark('s-ping',[12,11,14,9,13,11,14,32,15,11,14,10,13,18,12,10,14,11,latency()])],
  ];
  return `<div class="stats">${items.map(([id, image, color, label, value, unit, graph]) =>
    `<button class="card stat ${color}" data-page="${id}">
      <span class="stat-label"><span class="tile">${icon(image)}</span>${label}</span>
      <span class="stat-body"><strong>${value}<small>${unit}</small></strong>${graph}</span>
    </button>`).join('')}</div>`;
}

let samples = [];
function sampleTime(fraction, tooltip = false) {
  const ms = account ? samples[0][2] + fraction * (samples.at(-1)[2] - samples[0][2])
    : trafficChecked - (1 - fraction) * hours * 3600000;
  const date = new Date(ms);
  const span = account ? samples.at(-1)[2] - samples[0][2] : hours * 3600000;
  if (span < 60000) return date.toLocaleTimeString(i18n.locale);
  if (span < 36 * 3600000) return time(date);
  const day = date.toLocaleDateString(i18n.locale, {day:'2-digit', month:'2-digit'});
  return tooltip ? day + ' ' + time(date) : day;
}

function trafficControls() {
  if (!account || !devices.length) return '';
  const routers = devices.map(d => `<option value="${d.serverId}" ${trafficId === d.serverId ? 'selected' : ''}>${escapeText(d.name)}</option>`);
  const ports = series.map((s, i) => `<option value="${i}" ${seriesIndex === i ? 'selected' : ''}>${escapeText(s.name)}</option>`);
  return `<div class="sources"><select id="traffic-device" aria-label="${tr('Dispositivo', 'Device')}">${routers.join('')}</select>
    ${ports.length ? `<select id="interface" aria-label="${tr('Interfaccia', 'Interface')}">${ports.join('')}</select>` : ''}</div>`;
}

function chartSamples() {
  return account ? series[seriesIndex]?.points ?? [] : site.traffic(hours, demoTick);
}

function trafficStatus(points) {
  if (account && !trafficId) return '<span class="traffic-status" hidden></span>';
  const seconds = (account ? pollMs : demoMs) / 1000;
  const last = account && points.length ? new Date(points.at(-1)[2]).toLocaleString(i18n.locale) : '';
  const state = trafficFailures ? 'stale' : !points.length ? 'waiting' : 'active';
  const checked = trafficChecked?.toLocaleTimeString(i18n.locale);
  const label = trafficFailures ? tr('Riprovo…', 'Retrying…') : checked ? 'Auto · ' + checked : 'Auto';
  const title = trafficFailures ? tr('Aggiornamento non riuscito. Riprovo automaticamente.', 'Update failed. Retrying automatically.')
    : tr(`Controllo ogni ${seconds} s`, `Checking every ${seconds} s`);
  const lastCheck = checked ? tr(' · Ultimo controllo riuscito ', ' · Last successful check ') + checked : '';
  const detail = last ? tr(' · Ultimo campione ', ' · Last sample ') + last : '';
  return `<span class="traffic-status" data-state="${state}" title="${escapeText(title + lastCheck + detail)}">${label}</span>`;
}

function chart(large = false) {
  samples = chartSamples();
  const options = [[1,'1h'],[6,'6h'],[24,'24h'],[168,tr('7g', '7d')]];
  return `<section class="card chart ${large ? 'large' : ''}">
    <div class="heading"><h2>${account ? pages.traffic.label() : tr('Traffico WAN', 'WAN traffic')}</h2>
      ${trafficStatus(samples)}
      <div class="segments" aria-label="${tr('Intervallo di tempo', 'Time range')}">
        ${options.map(([h,label]) => `<button data-hours="${h}" aria-pressed="${hours === h}">${label}</button>`).join('')}
      </div>
    </div>${trafficControls()}
    <div class="traffic-data">${chartData(large)}</div>
  </section>`;
}

function chartData(large) {
  if (!samples.length) return empty(trafficHint());
  const divisions = account && samples.length > 1 ?
    Math.min(samples.length - 1, 6, Math.max(1, Math.floor((samples.at(-1)[2] - samples[0][2]) / 60000))) :
    (hours === 168 ? 7 : 6);
  const labels = account ? [tr('Ricezione', 'Receive'),tr('Invio', 'Send')] : ['Download','Upload'];
  const last = samples.at(-1);
  const rates = `<div class="rates">${labels.map((label, i) =>
    `<span class="${i ? 'up' : 'down'}">${icon(i ? 'arrow-up' : 'arrow-down')}${label}
      <b>${speed(last[i])}</b> Mbps</span>`).join('')}</div>`;
  if (samples.length < 2 || (account && last[2] <= samples[0][2])) {
    return rates + empty(tr('Servono almeno due campioni per il grafico.', 'The chart requires at least two samples.'));
  }
  const peak = samples.reduce((max,[rx,tx]) => Math.max(max,rx,tx),0);
  const unit = 10 ** Math.max(-3, Math.floor(Math.log10(peak || 1)) - 1);
  const scale = account ? 4 * Math.max(1, Math.ceil(peak / (4 * unit))) * unit : 400;
  const paths = ['down','up'].map((name, i) => {
    const values = samples.map(p => Math.round(400 - 400 * p[i] / scale));
    // Preserve uneven collection intervals and avoid smoothing measured traffic.
    const line = account ? values.map((y, idx) =>
      `${idx ? 'L' : 'M'}${800 * (samples[idx][2] - samples[0][2]) / (last[2] - samples[0][2])} ${y}`).join(' ')
      : curve(values, 800 / (samples.length - 1));
    return `<g class="${name}">
      <defs><linearGradient id="${name}-fill" x2="0" y2="1">
        <stop stop-color="currentColor" stop-opacity=".32"/><stop offset="1" stop-color="currentColor" stop-opacity=".015"/>
      </linearGradient></defs>
      <path d="${line} V400 H0 Z" fill="url(#${name}-fill)"/>
      <path d="${line}" fill="none" stroke="currentColor" stroke-width="2.25"
        stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    </g>`;
  }).join('');
  return `${rates}
    <div class="plot">
      ${[4,3,2,1,0].map((n, i) => `<div class="gridline" style="top:${i*25}%"><span>${(scale*n/4).toLocaleString(i18n.locale,{notation:'compact'})}</span></div>`).join('')}
      <svg viewBox="0 0 800 400" preserveAspectRatio="none" aria-label="${tr('Traffico in megabit al secondo', 'Traffic in megabits per second')}">${paths}</svg>
      ${last.slice(0,2).map((rate, i) => `<i class="end ${i ? 'up' : 'down'}" style="bottom:${100*rate/scale}%"></i>`).join('')}
      <div class="axis">${Array.from({ length: divisions + 1 }, (_, i) =>
        `<span>${sampleTime(i/divisions)}</span>`).join('')}</div>
      <div class="probe" hidden><div></div></div>
    </div>
    ${large ? `<div class="summary">${labels.map((label, i) => {
      const values = samples.map(s => s[i]);
      return `<span>${tr('Media', 'Average')} · ${label} <b>${speed(values.reduce((a,b) => a+b) / values.length)} Mbps</b></span>
        <span>${tr('Picco', 'Peak')} · ${label} <b>${speed(values.reduce((a,b) => Math.max(a,b)))} Mbps</b></span>`;
    }).join('')}${account ? '' : `<span>${tr('Latenza attuale', 'Current latency')} <b>${latency()} ms</b></span>`}</div>` : ''}`;
}

function topology(full = false) {
  if (account) return networkMap.render(snapshot.network, full, missing('topology'));
  const node = id => {
    const d = devices[id];
    const parent = d.parent == null ? '' : ` data-parent="${d.parent}" data-linked`;
    return `<button class="node" data-node="${id}" data-device="${id}"${parent}><span>${hardware(d.type)}<i class="dot"></i></span>
       <b>${d.name}</b>${full ? `<small>${d.ip}</small>` : ''}</button>`;
  };
  const branch = id => {
    const children = devices.filter(d => d.parent === id);
    return `<div class="branch">${node(id)}${children.length ?
      `<div class="children">${children.map(d => branch(d.id)).join('')}</div>` : ''}</div>`;
  };
  return `<section class="card topology ${full ? 'large' : ''}">
    <div class="heading"><h2>${full ? tr('Mappa della rete', 'Network map') : pages.topology.label()}</h2>
      ${full ? `${networkMap.motionControl()}<span class="online"><i class="dot"></i>${devices.length} online</span>` :
        `<button class="link" data-page="topology">${tr('Apri mappa', 'Open map')} ${icon('chevron-right')}</button>`}</div>
    <div class="tree">${full ? branch(0) : `<div class="branch">${node(0)}
      <div class="children"><div class="branch">${node(1)}
        <div class="children">
          <div class="branch">${node(2)}</div><div class="branch">${node(3)}</div>
          <div class="branch"><button class="node more" data-page="topology"><span>+4</span><b>${tr('Altri', 'More')}</b></button></div>
        </div></div></div></div>`}</div>
  </section>`;
}

// Stage the whole list before its first paint, but only animate visible rows.
function revealRows(motion) {
  if (motion !== 'enter' || !['devices', 'clients'].includes(page) || !window.IntersectionObserver) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches) return;
  const list = main.querySelector('.list');
  const rows = list.querySelectorAll('.row');
  if (!rows.length) return;

  const observer = new IntersectionObserver(entries => {
    if (!list.isConnected || reduced.matches) return stop();
    const batch = [];
    for (const { target, intersectionRatio } of entries) {
      if (target === list) continue;
      if (intersectionRatio >= .01) batch.push(target);
      else finish(target); // Stop an unfinished entrance on fast scroll.
    }
    const step = Math.min(32, 300 / Math.max(1, batch.length - 1));
    batch.forEach((row, i) => {
      row.style.setProperty('--row-delay', Math.round(step * i) + 'ms');
      row.classList.add('row-in');
    });
  }, { root: main, threshold: .01 }); // Merely touching the viewport edge isn't visible.

  function finish(row) {
    if (!row.classList.replace('row-in', 'row-seen')) return;
    observer.unobserve(row);
    row.style.removeProperty('--row-delay');
  }
  function stop() {
    observer.disconnect();
    reduced.removeEventListener('change', stop);
    list.classList.remove('reveal-rows');
  }
  list.classList.add('reveal-rows');
  list.addEventListener('animationend', e => finish(e.target));
  reduced.addEventListener('change', stop);
  observer.observe(list); // Also catch navigation away after all rows have settled.
  for (const row of rows) observer.observe(row);
}

function deviceTable(list, compact = false) {
  return `<section class="card list">
    <div class="heading"><h2>${tr('Dispositivi', 'Devices')}</h2>${compact ?
      `<button class="link" data-page="devices">${tr('Vedi tutti', 'View all')} ${icon('chevron-right')}</button>` : ''}
    </div>
    <div class="device-grid columns"><span>${tr('Nome', 'Name')}</span><span>${tr('Modello', 'Model')}</span><span>${tr('Indirizzo IP', 'IP address')}</span>
      <span>CPU</span><span>Uptime</span><span>${tr('Stato', 'Status')}</span></div>
    ${list.map(d => `<button class="device-grid row" data-device="${d.id}">
      <strong>${hardware(d.type)}<span>${escapeText(d.name)}</span></strong><span>${escapeText(d.model)}</span><span>${escapeText(d.ip)}</span>
      <span class="usage">${d.cpu == null ? '—' : `<meter min="0" max="100" value="${cpuLoad(d)}"></meter>${Math.round(cpuLoad(d))}%`}</span>
      <span>${d.uptime}</span>${statusOf(d)}${icon('chevron-right')}
    </button>`).join('') || empty(tr('Nessun dispositivo visibile per questo account.', 'No devices are visible to this account.'))}
  </section>`;
}

function overview() {
  return `${stats()}<div class="panels">${chart()}${topology()}</div>${deviceTable(devices.slice(0,4), true)}`;
}

// Only replace panels that changed. The graph and its controls stay mounted.
function updatePanel(selector, html) {
  const panel = main.querySelector(selector);
  const template = document.createElement('template');
  template.innerHTML = html;
  const fresh = template.content.firstElementChild;
  if (!panel.isEqualNode(fresh)) panel.replaceWith(fresh);
}

function updateOverview(state) {
  // The rendered tree also contains the animated SVG and any highlighted
  // path. Compare the source markup so an unchanged tree keeps its phase.
  const previousMap = topology();
  const focused = document.activeElement;
  const region = ['.stats', '.topology', '.list', '#results'].find(selector => focused.closest(selector));
  const detail = modal.open ? activeDetails : null;
  // The UI stores row indices, which are only valid for a single snapshot.
  const deviceId = index => {
    const old = devices[index];
    return old && (account ? state.devices.find(d => d.serverId === old.serverId)?.id : old.id);
  };
  const clientId = index => {
    const old = clients[index];
    return old && (account ? state.clients.find(c => c.mac === old.mac)?.id : old.id);
  };
  const device = deviceId(detail?.device);
  const client = clientId(detail?.client);
  const focusDevice = deviceId(focused.dataset.device);
  const focusClient = clientId(focused.dataset.client);
  adoptSnapshot(state);
  updateTimestamp();
  main.dataset.motion = '';
  updatePanel('.stats', stats());
  const nextMap = topology();
  if (previousMap !== nextMap) {
    updatePanel('.topology', nextMap);
    networkMap.mount();
  }
  updatePanel('.list', deviceTable(devices.slice(0, 4), true));
  if (!results.hidden) showResults();
  if (detail && !detail.info) {
    if (device != null) showDetails({ device: String(device) });
    else if (client != null) showDetails({ client: String(client) });
    else modal.close();
  }
  if (region && !focused.isConnected) {
    const match = [...$(region).querySelectorAll('button')].find(({ dataset }) =>
      (focusDevice != null && Number(dataset.device) === focusDevice) ||
      (focusClient != null && Number(dataset.client) === focusClient) ||
      (focused.dataset.page && dataset.page === focused.dataset.page));
    match?.focus({ preventScroll: true });
  }
  if (!account) return;
  const nextId = selectedTrafficDevice()?.serverId;
  if (trafficId !== nextId) {
    resetTraffic(nextId);
    replaceChart();
    startTraffic(true);
    return;
  }
  const select = $('#traffic-device');
  if (select && (devices.length !== select.options.length || devices.some((d, i) =>
    String(d.serverId) !== select.options[i].value || d.name !== select.options[i].text))) {
    select.replaceChildren(...devices.map(d => new Option(d.name, String(d.serverId))));
    select.value = String(trafficId);
  }
}

function clientTable(list, title = tr('Client connessi', 'Connected clients')) {
  return `<section class="card list"><div class="heading"><h2>${title} · ${list.length}</h2></div>
    <div class="client-grid columns"><span>Client</span><span>${tr('Indirizzo IP', 'IP address')}</span>
      <span>${tr('Dispositivo', 'Device')}</span><span>${tr('Connessione', 'Connection')}</span></div>
    ${list.map(c => `<button data-client="${c.id}" class="client-grid row">
      <strong>${icon(c.icon)}<span>${escapeText(c.name)}</span></strong><span>${escapeText(c.ip)}</span><span>${escapeText(c.device?.name)}</span>
      <span>${escapeText(c.link)}</span>${icon('chevron-right')}</button>`).join('') ||
      empty(missing('clients') ? tr('Client non disponibili.', 'Clients unavailable.') : tr('Nessun client connesso.', 'No connected clients.'))}</section>`;
}

function wireless() {
  const cards = devices.filter(d => d.wifi).map(d => {
    const count = missing('clients') ? '—' : wifi.filter(c => c.device === d).length;
    return `<button data-device="${d.id}" class="card stat violet">
      <span class="stat-label">${icon('wifi')} ${escapeText(d.name)}</span>
      <span class="stat-body"><strong>${count}<small>${tr('client', count === 1 ? 'client' : 'clients')}</small></strong>${hardware(d.type)}</span>
    </button>`;
  });
  return `<div class="stats">${cards.join('')}</div>${clientTable(wifi, tr('Client Wi-Fi', 'Wi-Fi clients'))}`;
}

function eventLog() {
  if (account) return `<section class="card list"><div class="heading"><h2>${tr('Ultime attività', 'Recent activity')}</h2>${tr('Fino a 50 eventi', 'Up to 50 events')}</div>
    ${snapshot.events.map(e => `<button class="row activity" ${e.device ? `data-device="${e.device.id}"` : 'disabled'}>
      <span class="tile blue">${icon('bell')}</span><span>${escapeText(e.message)}
      <small>${escapeText(e.topic)} · ${escapeText(e.severity)}</small></span>
      <span>${escapeText(e.device?.name)}</span><span>${e.time}</span>${e.device ? icon('chevron-right') : ''}
    </button>`).join('') || empty(missing('events') ? tr('Eventi non disponibili.', 'Events unavailable.') : tr('Nessun evento.', 'No events.'))}</section>`;
  return `<section class="card list"><div class="heading"><h2>${tr('Ultime attività', 'Recent activity')}</h2>
    ${unread ? `<button class="link" id="read-all">${tr('Segna tutti come letti', 'Mark all as read')}</button>` : tr('Tutti letti', 'All read')}</div>
    ${site.events.map(([minutes, image, title, id, note], i) =>
      `<button class="activity row" data-device="${id}">
        <span class="tile blue">${icon(image)}</span><span><b>${title}</b><small>${note}</small></span>
        <span>${devices[id].name}</span><span>${minutesAgo(minutes)}</span>
        ${i < unread ? '<i class="dot"></i>' : ''}</button>`).join('')}</section>`;
}

function backups() {
  if (account) return `<section class="card list"><div class="heading"><h2>${tr('Ultimi backup', 'Recent backups')}</h2>${tr('Fino a 50 file', 'Up to 50 files')}</div>
    <div class="client-grid columns"><span>${tr('Dispositivo e file', 'Device and file')}</span><span>${tr('Data', 'Date')}</span><span>${tr('Dimensione', 'Size')}</span><span>${tr('Tipo', 'Type')}</span></div>
    ${snapshot.backups.map(b => `<button class="client-grid row backup" ${b.device ? `data-device="${b.device.id}"` : 'disabled'}>
      <span>${escapeText(b.device?.name)}<small>${escapeText(b.filename)}</small></span><span>${b.time}</span>
      <span>${b.size}</span><span>${escapeText(b.type)}</span>${b.device ? icon('chevron-right') : ''}
    </button>`).join('') || empty(missing('backups') ? tr('Backup non disponibili.', 'Backups unavailable.') : tr('Nessun backup.', 'No backups.'))}</section>`;
  return `<section class="card list"><div class="heading"><h2>${tr('Backup automatici', 'Automatic backups')}</h2>${tr('Solo lettura', 'Read-only')}</div>
    <div class="client-grid columns"><span>${tr('Dispositivo', 'Device')}</span><span>${tr('Ultimo backup', 'Latest backup')}</span><span>${tr('Dimensione', 'Size')}</span><span>${tr('Esito', 'Result')}</span></div>
    ${devices.map(d => `<button class="client-grid row" data-device="${d.id}">
      <strong>${hardware(d.type)}${d.name}</strong><span>${minutesAgo([11,63,96,98,105,110,118,123][d.id])}</span>
      <span>${128 + 13 * d.id} KB</span><span class="online">${icon('check')}${tr('Completato', 'Completed')}</span>
      ${icon('chevron-right')}</button>`).join('')}</section>`;
}

function settings() {
  const themes = {system: 'System', light: 'Light', dark: 'Dark'};
  return `<section class="card preferences"><h2>${tr('Aspetto', 'Appearance')}</h2>
    <div class="language-row"><label for="settings-language">${tr('Lingua', 'Language')}</label>
      ${i18n.selector('settings-language')}</div>
    <div class="theme-row"><span id="theme-label">${tr('Tema dell’app', 'App theme')}</span>
      <div class="segments" role="group" aria-labelledby="theme-label">${[...appearance.modes].map(([value,label]) =>
        `<button data-theme-choice="${value}" aria-pressed="${appearance.current === value}">${tr(label, themes[value])}</button>`).join('')}</div></div>
    <p id="theme-warning" role="status" ${themeSaveFailed ? '' : 'hidden'}>${tr(
      'Tema applicato solo per questa sessione. Impossibile salvare la preferenza.',
      'Could not save your theme. It applies to this session only.')}</p>
    <h2>${account ? tr('Sessione · Solo lettura', 'Session · Read-only') : tr('Modalità demo', 'Demo mode')}</h2>
    <p>${account ? `${escapeText(account.user.username)} · ${escapeText(account.server)}` :
      tr('La modalità demo mostra dati simulati e non si collega a un server.', 'Demo mode uses simulated data and does not connect to a server.')}</p>
    <div>${tr('Versione desktop', 'Desktop version')} <span><b>${$('#version').textContent}</b> <span class="beta">BETA</span></span></div>
    <div>${tr('Ricerca rapida', 'Quick search')} <kbd>⌘ K &nbsp; / &nbsp; Ctrl K</kbd></div>
    <div>${tr('Chiudi la ricerca o il dettaglio', 'Close search or details')} <kbd>Esc</kbd></div>
    ${logoutButton()}
    </section>`;
}

function logoutButton() {
  return session.native ? `<button data-logout class="secondary">${account ? tr('Disconnetti', 'Sign out') : tr('Torna all’accesso', 'Back to sign-in')}</button>` : '';
}

function details(title, picture, rows, action = '') {
  const keepFocus = modal.open && document.activeElement.closest('dialog button');
  modal.innerHTML = `<button class="tool close" aria-label="${tr('Chiudi', 'Close')}">${icon('x')}</button>
    <div class="detail">${picture}<h2 id="modal-title">${escapeText(title)}</h2></div>
    <dl>${rows.map(([k,v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>${action}`;
  if (!modal.open) modal.showModal();
  else if (keepFocus) modal.querySelector(keepFocus.matches('.close') ? '.close' : '.primary')?.focus({ preventScroll: true });
}

function deviceInfo(d) {
  details(d.name, hardware(d.type), [
    [tr('Stato', 'Status'), statusOf(d)], [tr('Modello', 'Model'),escapeText(d.model)], [tr('Indirizzo IP', 'IP address'),escapeText(d.ip)],
    ['RouterOS',account ? escapeText(d.ros) : '7.20.6'],
    ...(!account ? [[tr('Collegato a', 'Connected to'), d.parent === null ? 'Internet' : devices[d.parent].name]] : []),
    [tr('CPU / Memoria', 'CPU / Memory'), [cpuLoad(d),d.ram].map(v => v == null ? '—' : Math.round(v) + '%').join(' / ')],
    ['Uptime',d.uptime], [tr('Client rilevati', 'Detected clients'),missing('clients') ? '—' : d.count],
  ], account ? `<button class="primary" data-traffic="${d.serverId}">${tr('Traffico delle interfacce', 'Interface traffic')}</button>` :
    `<button class="primary" data-page="topology">${tr('Mostra topologia', 'Show topology')}</button>`);
}

let activeDetails;
function showDetails({device, client, info}) {
  activeDetails = {device, client, info};
  if (device) {
    deviceInfo(devices[device]);
  } else if (client) {
    const c = clients[client];
    details(c.name, icon(c.icon), [
      [tr('Indirizzo IP', 'IP address'), escapeText(c.ip)],
      [tr('Connessione', 'Connection'), escapeText(c.link)],
      ...(account ? [['MAC', escapeText(c.mac)]] : []),
      [tr('Dispositivo', 'Device'), escapeText(c.device?.name)],
    ], c.device ? `<button class="primary" data-device="${c.device.id}">${tr('Apri', 'Open')} ${escapeText(c.device.name)}</button>` : '');
  } else if (info) {
    details(account ? tr('Sessione', 'Session') : tr('Modalità demo', 'Demo mode'),
      '<img src="control-center.svg" width="54" height="54" alt="">', account ? [
        ['Server', escapeText(account.server)],
        [tr('Utente', 'User'), escapeText(account.user.username)],
        [tr('Ruolo', 'Role'), escapeText(account.user.role)],
        [tr('Accesso', 'Access'), tr('Solo lettura', 'Read-only')],
      ] : [
        [tr('Origine dati', 'Data source'), tr('Simulazione locale', 'Local simulation')],
        [tr('Connessioni al server', 'Server connections'), tr('Nessuna', 'None')],
        [tr('Accesso ai router', 'Router access'), tr('Nessuno', 'None')],
      ], logoutButton());
  }
}

document.addEventListener('languagechange', () => {
  if (frame.hidden) return;
  // Only rebuild the view. Keep the current snapshot, chart selection and
  // pending requests, including on a read-only server connection.
  renderNotice();
  render();
  if (!results.hidden) showResults();
  if (modal.open) showDetails(activeDetails);
});

function showResults() {
  const term = search.value.toLowerCase().trim();
  const matches = [];
  function match(key, id, symbol, label, desc) {
    if (matches.length < 7 && (label + ' ' + desc).toLowerCase().includes(term)) {
      matches.push(`<button data-${key}="${id}">${symbol}${escapeText(label)}<small>${escapeText(desc)}</small></button>`);
    }
  }
  devices.forEach(d => match('device', d.id, hardware(d.type), d.name, d.ip + ' · ' + d.model));
  clients.forEach(c => match('client', c.id, icon(c.icon), c.name, c.ip));
  Object.entries(pages).forEach(([id, {label, image}]) => match('page', id, icon(image), label(), tr('Sezione', 'Section')));
  results.hidden = !term;
  results.innerHTML = matches.join('') || `<p>${tr('Nessun risultato', 'No results')}</p>`;
}

function hideResults() {
  results.hidden = true;
  search.value = '';
  search.blur();
}
search.addEventListener('input', showResults);
document.addEventListener('focusin', e => {
  if (!e.target.closest('.search') && !results.hidden) hideResults();
});
document.addEventListener('keydown', e => {
  if (modal.open || frame.hidden) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    search.focus();
    search.select();
  }
  if (e.key === 'Escape') hideResults();
  if (e.target === search && e.key === 'Enter' && !results.hidden) results.querySelector('button')?.click();
});

let timeout;
async function refresh() {
  stopOverview();
  if (account) {
    const active = account;
    $('#refresh').disabled = true;
    try {
      if (overviewFlight) await overviewFlight.catch(() => {});
      if (active !== account) return;
      const state = await session.snapshot();
      if (active !== account) return;
      if (modal.open) modal.close();
      setSnapshot(state);
    } catch {
      if (active === account) {
        refreshFailed = true;
        renderNotice();
      }
      return;
    } finally {
      if (active === account) {
        $('#refresh').disabled = false;
        overviewDue = Date.now() + pollMs;
        scheduleOverview();
      }
    }
  } else {
    tick++;
    demoTick++;
    updated = new Date();
    trafficChecked = updated;
    render('update');
    overviewDue = Date.now() + pollMs;
    scheduleOverview();
  }
  $('#toast').classList.add('visible');
  clearTimeout(timeout);
  timeout = setTimeout(() => $('#toast').classList.remove('visible'), 1800);
}

document.addEventListener('click', e => {
  const btn = e.target.closest('button');
  if (!e.target.closest('.search') || btn) hideResults();
  if (e.target === modal) {
    const rect = modal.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) modal.close();
  }
  if (!btn) return;
  if (modal.open) modal.close();
  const data = btn.dataset;
  if (btn.matches('[data-logout]')) {
    void session.logout();
  } else if (data.page || data.traffic) {
    const wasVisible = showsTraffic();
    if (data.traffic) resetTraffic(Number(data.traffic));
    const next = data.page ?? 'traffic';
    const changed = page !== next;
    page = next;
    render(changed ? 'enter' : '');
    if (page === 'overview') scheduleOverview();
    else stopOverview();
    if (!showsTraffic()) stopTraffic();
    else if (!wasVisible || data.traffic) startTraffic();
    main.scrollTop = 0;
    main.focus();
  } else if (data.device || data.client || data.info) {
    showDetails(data);
  } else if (data.hours) {
    const shift = segmentShift(btn);
    if (hours === Number(data.hours)) return;
    hours = Number(data.hours);
    if (account) resetTraffic(trafficId);
    replaceChart();
    startTraffic();
    const current = $(`[data-hours="${hours}"]`);
    slideSelection(current, shift);
    current.focus({preventScroll:true});
  } else if (appearance.modes.has(data.themeChoice)) {
    const shift = segmentShift(btn);
    appearance.select(data.themeChoice);
    for (const option of main.querySelectorAll('[data-theme-choice]')) {
      option.setAttribute('aria-pressed', String(option === btn));
    }
    slideSelection(btn, shift);
    void session.setTheme(data.themeChoice).then(saved => {
      if (appearance.current !== data.themeChoice) return;
      themeSaveFailed = !saved;
      if ($('#theme-warning')) $('#theme-warning').hidden = saved;
    });
  } else if (btn.id === 'refresh') {
    refresh();
  } else if (btn.id === 'read-all') {
    unread = 0;
    render();
  } else if (btn.matches('.sidebar-toggle')) {
    const collapsed = frame.classList.toggle('collapsed');
    $('#sidebar').inert = collapsed;
    $(collapsed ? 'header .sidebar-toggle' : 'aside .sidebar-toggle').focus({preventScroll:true});
  } else if (data.window === 'zoom') {
    frame.classList.toggle('zoom');
  } else if (data.window || btn.id === 'restore') {
    frame.hidden = !frame.hidden;
    $('#restore').hidden = !frame.hidden;
    syncPolling();
  }
});

main.addEventListener('change', e => {
  if (e.target.id === 'traffic-device') {
    resetTraffic(Number(e.target.value));
    startTraffic();
  } else if (e.target.id === 'interface') {
    seriesIndex = Number(e.target.value);
    preferredPort = { id: trafficId, name: series[seriesIndex].name };
  } else return;
  replaceChart();
});

main.addEventListener('pointermove', e => {
  const plot = e.target.closest('.plot');
  const probe = $('.probe');
  if (!probe) return;
  probe.hidden = !plot;
  if (!plot) return;
  // The user can inspect any sample immediately, even during the reveal.
  plot.classList.remove('tracing');
  const rect = plot.getBoundingClientRect();
  const fraction = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  showProbe(probe, fraction);
});

function showProbe(probe, fraction) {
  probe.hidden = false;
  probe.dataset.fraction = String(fraction);
  const duration = account ? samples.at(-1)[2] - samples[0][2] : 0;
  const target = account ? samples[0][2] + fraction * duration : 0;
  const index = account ? samples.reduce((best,p,i) =>
    Math.abs(p[2] - target) < Math.abs(samples[best][2] - target) ? i : best, 0)
    : Math.round(fraction * (samples.length - 1));
  const [down, up] = samples[index];
  const position = account ? (samples[index][2] - samples[0][2]) / duration : index / (samples.length - 1);
  probe.style.left = position * 100 + '%';
  probe.classList.toggle('right', position > .5);
  probe.firstElementChild.textContent = `${sampleTime(position, true)} · ↓ ${speed(down)} / ↑ ${speed(up)} Mbps`;
}
main.addEventListener('pointerleave', () => {
  if ($('.probe')) $('.probe').hidden = true;
});
const session = createSession();
if (session.native) void session.start();
else enterApp(null, site);
