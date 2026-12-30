'use strict';

// The web console chooses the parents, order and slots. Only the presentation
// is desktop-specific. No connection is inferred from a name or an IP address.
const networkMap = (() => {
  const name = n => n.kind === 'clientGroup' ? n.count + tr(' host', ' hosts') : n.name;
  const labels = edge => [edge.label, ...(edge.folded ?? [])].filter(Boolean);
  function connections(network) {
    const index = new Map(network.nodes.map(n => [n.id, { node: n, links: [], children: [] }]));
    for (const n of network.nodes) index.get(n.parent)?.children.push(n);
    for (const edge of network.edges) {
      const a = index.get(edge.source);
      const b = index.get(edge.target);
      if (!a || !b || a === b) continue;
      a.links.push({ peer: b.node, edge });
      b.links.push({ peer: a.node, edge });
    }
    return index;
  }

  // Decorative pulses indicate the structure, not packet measurements.
  // A parallel pair can still be connected if one cable is blocked.
  function connected(n, index) {
    return n.device?.status === 'online' && index.get(n.parent)?.node.device?.status === 'online' &&
      index.get(n.id).links.some(({ peer, edge }) => peer.id === n.parent &&
        edge.kind === 'discovered' && !edge.down && edge.role !== 'blocked');
  }

  function wire(a, b, d, active, depth) {
    const attrs = `data-a="${escapeText(a)}" data-b="${escapeText(b)}" d="${d}" vector-effect="non-scaling-stroke"`;
    const phase = Math.round(depth * 870) % 3600;
    return `<path class="map-route" ${attrs}/>` + (active ?
      `<path class="map-flow" ${attrs} style="--phase:${phase - 3600}ms"/>` : '');
  }

  function card(n, index, full) {
    const { links } = index.get(n.id);
    const status = n.device?.status;
    const state = status === 'online' ? 'Online' : status === 'offline' ? 'Offline' :
      n.device ? tr('Stato ignoto', 'Unknown status') : tr('Non gestito', 'Unmanaged');
    const tip = [[name(n), n.ip !== '—' ? n.ip : '', state].filter(Boolean).join(' · ')];
    let count = 0;
    for (const { peer, edge } of links) {
      if (peer.id === n.parent) count += 1 + (edge.folded?.length ?? 0);
      tip.push([name(peer), ...labels(edge)].join(' · '));
    }
    const parent = n.parent ? ` data-parent="${escapeText(n.parent)}"${connected(n, index) ? ' data-linked' : ''}` : '';
    const action = n.device ? ` data-device="${n.device.id}"` : '';
    const tag = n.device ? 'button' : 'div';
    const badge = full && count > 1 ? `<em>×${count}</em>` : '';
    const dot = n.device ? `<i class="dot ${status}"></i>` : '';
    const subtitle = n.ip && n.ip !== '—' ? n.ip : n.device ? '—' : tr('Non gestito', 'Unmanaged');
    return `<${tag} class="node${n.kind === 'clientGroup' ? ' host-group' : ''}" data-node="${escapeText(n.id)}"${parent}${action}
        title="${escapeText(tip.join('\n'))}" aria-label="${escapeText(tip[0])}">
      <span>${n.kind === 'clientGroup' ? icon('monitor') : hardware(n.type)}${dot}${badge}</span>
      <b>${escapeText(name(n))}</b>${full ? `<small>${escapeText(subtitle)}</small>` : ''}
    </${tag}>`;
  }

  // Keep the overview legible even for a fleet with hundreds of devices.
  // Show a real branch up to three levels deep, with no synthetic links.
  function preview(nodes, index) {
    const ranked = list => [...list].sort((a, b) =>
      index.get(b.id).children.length - index.get(a.id).children.length ||
      Number(!!b.device) - Number(!!a.device) || a.y - b.y || a.x - b.x);
    const roots = ranked(nodes.filter(n => !index.has(n.parent)));
    const root = roots[0];
    const children = ranked(index.get(root.id).children);
    let shown = 0;
    function branch(n, branches = '') {
      shown++;
      return `<div class="branch">${card(n, index, false)}${branches ? `<div class="children">${branches}</div>` : ''}</div>`;
    }
    let body;
    if (!children.length) {
      body = `<div class="map-peers">${roots.slice(0, 3).map(n => branch(n)).join('')}</div>`;
    } else {
      const level = children.slice(0, 3);
      let spare = 3 - level.length;
      body = branch(root, level.map(child => {
        const leaves = ranked(index.get(child.id).children).slice(0, 1 + spare);
        spare -= Math.max(0, leaves.length - 1);
        return branch(child, leaves.map(leaf => branch(leaf)).join(''));
      }).join(''));
    }
    return { body: `<div class="tree map-preview">${body}</div>`, more: nodes.length - shown };
  }

  // Use the web layout's slots but keep labels, hardware and status dots at
  // the same size as in the demo when the window is wider than the tree.
  function board(list, index) {
    if (!list.length) return '';
    const slot = 160, row = 150;
    const points = new Map();
    const left = Math.min(...list.map(n => n.x));
    const top = Math.min(...list.map(n => n.y));
    let width = 0, height = 0;
    for (const n of list) {
      const x = slot * ((n.x - left) / webTopology.SLOT_W + (n.kind === 'clientGroup' ? 0.375 : 0.5));
      const y = row * ((n.y - top) / webTopology.ROW_H) + 18;
      points.set(n.id, { x, y });
      width = Math.max(width, x + slot / 2);
      height = Math.max(height, y + 108);
    }

    // Children sharing a shelf use a common rail. Wrapped rows are fed down
    // the outer margin, so a connection never runs through the row above.
    const paths = [], wires = [];
    const extents = new Map();
    for (const n of [...list].sort((a, b) => b.y - a.y)) {
      const { x, y } = points.get(n.id);
      const depth = (y - 18) / row;
      const route = (child, path) => wires.push(wire(n.id, child.id, path, connected(child, index), depth));
      const rows = new Map();
      let min = x;
      for (const child of index.get(n.id).children) {
        const to = points.get(child.id);
        if (!to) continue;
        min = Math.min(min, extents.get(child.id) ?? to.x);
        if (to.y === y) {
          const side = Math.sign(to.x - x);
          const path = `M${x + 45 * side} ${y + 24}H${to.x - 45 * side}`;
          paths.push(path);
          route(child, path);
        } else {
          if (!rows.has(to.y)) rows.set(to.y, []);
          rows.get(to.y).push(child);
        }
      }
      extents.set(n.id, min);
      const tiers = [...rows.keys()].sort((a, b) => a - b);
      if (!tiers.length) continue;
      const railY = tiers[0] - 31;
      paths.push(`M${x} ${y + 87}V${railY}`);
      const side = min - slot / 2 + 5;
      if (tiers.length > 1) paths.push(`M${x} ${railY}H${side}V${tiers.at(-1) - 31}`);
      for (const ty of tiers) {
        const children = rows.get(ty);
        const xs = children.map(child => points.get(child.id).x);
        const start = ty === tiers[0] ? x : side;
        const line = ty - 31;
        paths.push(`M${Math.min(start, ...xs)} ${line}H${Math.max(start, ...xs)}`);
        const trunk = `M${x} ${y + 87}V${railY}` + (ty === tiers[0] ? '' : `H${side}V${line}`);
        for (const [i, child] of children.entries()) {
          paths.push(`M${xs[i]} ${line}V${ty}`);
          route(child, `${trunk}H${xs[i]}V${ty}`);
        }
      }
    }
    // Keep redundant paths out of the tree. Reveal them when either end is
    // focused. A direct connection between two top nodes is always visible.
    const extra = [];
    for (const n of list) {
      const seen = new Set();
      const from = points.get(n.id);
      for (const { peer } of index.get(n.id).links) {
        if (n.id >= peer.id || n.parent === peer.id || peer.parent === n.id || seen.has(peer.id)) continue;
        const to = points.get(peer.id);
        if (!to) continue;
        seen.add(peer.id);
        const bend = from.x === to.x ? 105 : 0;
        const rise = from.y === to.y ? -18 : 24;
        const path = `M${from.x} ${from.y + 24}C${from.x + bend} ${from.y + rise} ${to.x + bend} ${to.y + rise} ${to.x} ${to.y + 24}`;
        extra.push(`<path class="map-extra${!n.parent && !peer.parent ? ' top-link' : ''}" data-a="${escapeText(n.id)}"
          data-b="${escapeText(peer.id)}" d="${path}" vector-effect="non-scaling-stroke"/>`);
      }
    }
    const nodes = [...list].sort((a, b) => a.y - b.y || a.x - b.x).map(n => {
      const { x, y } = points.get(n.id);
      const delay = Math.min(5, Math.round((y - 18) / row)) * 105 + 95;
      return `<div class="map-point" style="left:${100 * x / width}%;top:${y}px;--start:${delay}ms">${card(n, index, true)}</div>`;
    });
    return `<div class="tree map-viewport" aria-label="${tr('Mappa della rete','Network map')}" tabindex="0" role="region">
      <div class="map-surface" style="min-width:${width}px;height:${height}px">
        <svg class="map-lines" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">
          <path d="${paths.join(' ')}" vector-effect="non-scaling-stroke"/>${wires.join('')}${extra.join('')}
        </svg>${nodes.join('')}
      </div></div>`;
  }

  function linkList(edges, index) {
    const rows = [];
    function endpoint(id) {
      const n = index.get(id).node;
      const label = escapeText(name(n));
      return n.device ? `<button data-device="${n.device.id}">${label}</button>` : `<span>${label}</span>`;
    }
    for (const edge of edges) {
      if (edge.kind === 'client' || !index.has(edge.source) || !index.has(edge.target)) continue;
      const state = edge.down ? tr('Inattivo', 'Down') : edge.role === 'blocked' ? tr('Bloccato', 'Blocked') :
        edge.kind === 'hand' ? tr('Manuale', 'Manual') : '';
      const ports = labels(edge).map(label => `<span>${escapeText(label)}</span>`).join('');
      rows.push(`<li>${endpoint(edge.source)}<div>${ports || '↔'}${state ? `<strong>${state}</strong>` : ''}</div>${endpoint(edge.target)}</li>`);
    }
    if (!rows.length) return '';
    return `<details class="map-links"><summary>${tr('Collegamenti e porte', 'Links and ports')}</summary>
      <ul>${rows.join('')}</ul></details>`;
  }

  function render(network, full, unavailable) {
    const { nodes, edges } = network;
    const index = connections(network);
    let controls = '', body = '', more = 0;
    if (unavailable || !nodes.length) {
      body = empty(unavailable ? tr('Topologia non disponibile.', 'Topology unavailable.') :
        tr('Nessun dispositivo visibile per questo account.', 'No devices are visible to this account.'));
    } else if (!full) {
      ({ body, more } = preview(nodes, index));
    } else {
      const isolated = [], linked = [];
      for (const n of nodes) {
        const { links, children } = index.get(n.id);
        (links.length || children.length || n.parent ? linked : isolated).push(n);
      }
      if (linked.length) {
        const fit = tr('Adatta', 'Fit');
        controls = motionControl() + `<div class="map-zoom">
          <button data-zoom="out" aria-label="${tr('Riduci', 'Zoom out')}">−</button>
          <button data-zoom="reset" title="${tr('Dimensioni originali', 'Actual size')}">100%</button>
          <button data-zoom="in" aria-label="${tr('Ingrandisci', 'Zoom in')}">+</button>
          <button data-zoom="fit">${fit}</button>
        </div>`;
        body = board(linked, index);
      }
      if (isolated.length) {
        body += `<h3 class="map-subtitle">${tr('Senza collegamenti', 'Unconnected')} · ${isolated.length}</h3>
          <div class="tree map-isolated">${isolated.map(n => card(n, index, true)).join('')}</div>`;
      }
      body += linkList(edges, index);
    }
    const online = nodes.filter(n => n.device?.status === 'online').length;
    const status = unavailable || !nodes.length ? '' :
      `<span class="online"><i class="dot"></i>${online} online</span>`;
    const open = `<button class="link" data-page="topology">${tr('Apri mappa', 'Open map')}${more ? ' (+' + more + ')' : ''} ${icon('chevron-right')}</button>`;
    return `<section class="card topology live-map${full ? ' large' : ''}">
      <div class="heading"><h2>${full ? tr('Mappa della rete', 'Network map') : pages.topology.label()}</h2>
      ${full ? controls + status : open}</div>${body}</section>`;
  }

  // The demo and the dashboard use a flex tree. Measure its stationary
  // branches (never the animated buttons) only when their container resizes.
  function branchWires(tree) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'map-lines');
    svg.setAttribute('aria-hidden', 'true');
    tree.prepend(svg);
    function draw() {
      const rect = tree.getBoundingClientRect();
      const wires = [];
      for (const n of tree.querySelectorAll('.node[data-parent]')) {
        const branch = n.parentElement;
        const group = branch.parentElement;
        if (!group.matches('.children')) continue;
        const a = group.getBoundingClientRect();
        const b = branch.getBoundingClientRect();
        const sx = a.left - rect.left + a.width / 2;
        const tx = b.left - rect.left + b.width / 2;
        const sy = a.top - rect.top, ty = b.top - rect.top;
        const d = `M${sx} ${sy}V${(sy + ty) / 2}H${tx}V${ty}`;
        const depth = group.parentElement.closest('.children') ? 1 : 0;
        wires.push(wire(n.dataset.parent, n.dataset.node, d, n.hasAttribute('data-linked'), depth));
      }
      svg.innerHTML = wires.join('');
    }
    draw();
    return draw;
  }

  let paused = false;
  const motionLabel = () => paused ? tr('Riprendi animazioni', 'Resume animations') :
    tr('Pausa animazioni', 'Pause animations');
  function motionControl() {
    return `<button type="button" class="map-motion" title="${motionLabel()}" aria-label="${motionLabel()}">
      <svg class="icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M7 5v10M13 5v10"/><path d="M6 4l9 6-9 6z"/></svg>
    </button>`;
  }

  function interactions(panel) {
    const nodes = new Map([...panel.querySelectorAll('.node[data-node]')].map(n => [n.dataset.node, n]));
    const control = panel.querySelector('.map-motion');
    panel.toggleAttribute('data-paused', paused);
    if (control) control.onclick = () => {
      paused = !paused;
      panel.toggleAttribute('data-paused', paused);
      control.title = motionLabel();
      control.setAttribute('aria-label', control.title);
    };
    const extras = [...panel.querySelectorAll('.map-extra')];
    let active;
    function highlight(node) {
      if (node === active) return;
      active = node;
      const id = node?.dataset.node;
      for (const line of extras) line.classList.toggle('active', line.dataset.a === id || line.dataset.b === id);
      const route = new Set();
      for (let n = node; n && !route.has(n.dataset.node); n = nodes.get(n.dataset.parent)) route.add(n.dataset.node);
      for (const [key, card] of nodes) card.classList.toggle('on-route', route.has(key));
      for (const path of panel.querySelectorAll('.map-route, .map-flow')) {
        path.classList.toggle('on-route', route.has(path.dataset.b));
      }
    }
    const selector = '.node[data-node]';
    panel.addEventListener('pointerover', e => highlight(e.target.closest(selector)));
    panel.addEventListener('pointerleave', () => highlight(panel.querySelector(selector + ':focus-visible')));
    panel.addEventListener('focusin', e => highlight(e.target.closest(selector)));
    panel.addEventListener('focusout', () => highlight(null));
    return () => {
      const current = active;
      active = null;
      highlight(current ?? panel.querySelector(selector + ':hover'));
    };
  }

  let observer, visibility;
  function mount() {
    observer?.disconnect();
    visibility?.disconnect();
    const panel = $('.topology');
    if (!panel) return;
    const restore = interactions(panel);
    visibility = new IntersectionObserver(([entry]) => panel.toggleAttribute('data-offscreen', !entry.isIntersecting));
    visibility.observe(panel);
    const viewport = $('.map-viewport');
    if (!viewport) {
      const tree = panel.querySelector('.tree:not(.map-isolated)');
      if (!tree) return;
      const draw = branchWires(tree);
      observer = new ResizeObserver(() => { draw(); restore(); });
      observer.observe(tree);
      return;
    }
    const surface = viewport.querySelector('.map-surface');
    const width = parseFloat(surface.style.minWidth);
    const height = parseFloat(surface.style.height);
    const controls = $('.map-zoom');
    const min = 0.15, max = 2;
    let mode = 'auto', scale = 1;
    function resize() {
      if (!viewport.clientWidth) return;
      const available = parseFloat(getComputedStyle(viewport).maxHeight);
      const fit = Math.min(viewport.clientWidth / width, available / height, 1);
      const next = mode === 'fit' ? fit : mode === 'auto' ? Math.max(0.75, fit) : mode;
      scale = mode === 'fit' ? fit : Math.min(max, Math.max(min, next));
      surface.style.zoom = scale;
      controls.querySelector('[data-zoom=reset]').textContent = Math.round(scale * 100) + '%';
      controls.querySelector('[data-zoom=out]').disabled = scale <= min;
      controls.querySelector('[data-zoom=in]').disabled = scale >= max;
    }
    controls.onclick = e => {
      const action = e.target.closest('button')?.dataset.zoom;
      if (!action) return;
      const cx = (viewport.scrollLeft + viewport.clientWidth / 2) / viewport.scrollWidth;
      const cy = (viewport.scrollTop + viewport.clientHeight / 2) / viewport.scrollHeight;
      mode = action === 'fit' ? 'fit' : action === 'reset' ? 1 : scale * (action === 'in' ? 1.2 : 1 / 1.2);
      resize();
      viewport.scrollLeft = cx * viewport.scrollWidth - viewport.clientWidth / 2;
      viewport.scrollTop = cy * viewport.scrollHeight - viewport.clientHeight / 2;
    };
    viewport.onpointerdown = e => {
      if (e.button !== 0 || e.pointerType !== 'mouse' || e.target.closest('.node') ||
          viewport.scrollWidth <= viewport.clientWidth && viewport.scrollHeight <= viewport.clientHeight) return;
      if (e.target === viewport && (e.offsetX >= viewport.clientWidth || e.offsetY >= viewport.clientHeight)) return;
      const x = e.clientX + viewport.scrollLeft, y = e.clientY + viewport.scrollTop;
      viewport.setPointerCapture(e.pointerId);
      viewport.onpointermove = move => viewport.scrollTo(x - move.clientX, y - move.clientY);
      viewport.onlostpointercapture = () => { viewport.onpointermove = null; };
    };
    resize();
    viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2;
    observer = new ResizeObserver(resize);
    observer.observe(viewport);
  }
  return { render, mount, motionControl };
})();
