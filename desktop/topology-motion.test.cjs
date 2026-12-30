'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright');
const { openMap, campus } = require('./topology.test.cjs');

const url = pathToFileURL(path.join(__dirname, 'ui', 'index.html')).href;
const network = {
  ...campus,
  links: campus.links.map(link => {
    // One of the two parallel core uplinks is still usable. The link to
    // SW Ingresso is blocked, the AP behind it is down, and AP Sala is offline.
    if ([2, 3].includes(link.id)) return { ...link, stp_role: 'alternate' };
    if (link.id === 5) return { ...link, link_type: 'ospf', link_state: 'down' };
    return link;
  }),
};

const edges = ids => ids.slice(1).map((child, i) => ids[i] + '>' + child);

async function settled(page) {
  // Keep the continuous signal isolated from finite entrance and hover transitions.
  await page.waitForFunction(() => {
    const map = document.querySelector('.topology');
    return map.querySelector('.map-flow') && !map.getAnimations({ subtree: true }).some(animation =>
      animation.playState === 'running' && Number.isFinite(animation.effect?.getComputedTiming().endTime));
  });
}

async function moving(page, required) {
  await settled(page);
  const paths = await page.evaluate(async () => {
    const lines = [...document.querySelectorAll('.topology .map-flow')];
    const offsets = lines.map(() => new Set());
    for (let frame = 0; frame < 8; frame++) {
      await new Promise(requestAnimationFrame);
      lines.forEach((line, index) => offsets[index].add(getComputedStyle(line).strokeDashoffset));
    }
    return lines.map((line, index) => {
      const style = getComputedStyle(line);
      return {
        pair: line.dataset.a + '>' + line.dataset.b,
        visible: line.getTotalLength() > 0 && style.visibility === 'visible' &&
          style.stroke !== 'none' && style.strokeDasharray !== 'none' && parseFloat(style.strokeWidth) > 0 &&
          Number(style.opacity) > 0 && !!line.ownerSVGElement.getClientRects().length,
        continuous: line.getAnimations().some(animation => animation.playState === 'running' &&
          animation.effect.getTiming().iterations === Infinity),
        changed: offsets[index].size > 1,
      };
    });
  });
  for (const pair of required) {
    const flow = paths.find(item => item.pair === pair);
    assert.ok(flow?.visible && flow.continuous && flow.changed, 'Missing continuous visible motion on ' + pair);
  }
  return paths.map(item => item.pair);
}

async function reduced(page) {
  await settled(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const state = await page.evaluate(async () => {
    const map = document.querySelector('.topology');
    const offsets = () => [...map.querySelectorAll('.map-flow')].map(line => getComputedStyle(line).strokeDashoffset);
    await new Promise(requestAnimationFrame);
    const before = offsets();
    for (let frame = 0; frame < 6; frame++) await new Promise(requestAnimationFrame);
    return {
      before, after: offsets(), reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      running: map.getAnimations({ subtree: true }).filter(animation =>
        animation.playState === 'running' && animation.effect.getComputedTiming().duration > 1)
        .map(animation => [animation.animationName ?? animation.transitionProperty, animation.effect.target.getAttribute('class')]),
    };
  });
  assert.ok(state.reduced);
  assert.deepEqual(state.after, state.before, 'SVG dashes still move with reduced motion');
  assert.deepEqual(state.running, [], 'Animations still running in the map');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
}

async function highlighted(page, ids) {
  const actual = await page.evaluate(() => ({
    nodes: [...document.querySelectorAll('.topology .node.on-route')].map(n => n.dataset.node ?? n.dataset.device).sort(),
    paths: [...document.querySelectorAll('.topology .map-flow.on-route')].map(n => n.dataset.a + '>' + n.dataset.b).sort(),
  }));
  assert.deepEqual(actual, { nodes: [...ids].sort(), paths: edges(ids).sort() });
}

async function pauseAndResume(page) {
  const control = page.locator('.topology.large .map-motion');
  assert.equal(await control.getAttribute('aria-label'), 'Pausa animazioni');
  await control.click();
  assert.equal(await control.getAttribute('aria-label'), 'Riprendi animazioni');
  const result = await control.evaluate(async button => {
    const lines = [...document.querySelectorAll('.topology .map-flow')];
    const offsets = () => lines.map(line => getComputedStyle(line).strokeDashoffset);
    const animations = lines.map(line => line.getAnimations().find(a => a.effect.getTiming().iterations === Infinity));
    await Promise.all(animations.map(a => a.ready));
    const paused = animations.every(a => a.playState === 'paused');
    const start = offsets();
    for (let frame = 0; frame < 8; frame++) await new Promise(requestAnimationFrame);
    const held = offsets();
    // Sample the exact frame that resumes, before the next paint.
    button.click();
    const resumed = offsets();
    for (let frame = 0; frame < 6; frame++) await new Promise(requestAnimationFrame);
    return { paused, start, held, resumed, later: offsets(), running: animations.every(a => a.playState === 'running') };
  });
  assert.ok(result.paused && result.running, 'Resume should continue the same animations');
  assert.deepEqual(result.held, result.start, 'Pulses moved while paused');
  assert.deepEqual(result.resumed, result.held, 'Resuming reset the animation');
  assert.notDeepEqual(result.later, result.resumed);
  assert.equal(await control.getAttribute('aria-label'), 'Pausa animazioni');
}

async function route(page, demo, full) {
  const names = demo
    ? (full ? ['Gateway', 'Core Switch', 'Office Switch', 'AP Guest'] : ['Gateway', 'Core Switch', 'AP Office'])
    : ['GW Campus', 'Core Campus', 'SW Uffici', ...(full ? ['AP Ufficio'] : [])];
  const buttons = page.locator('.topology .tree button.node[data-device]');
  const nodes = await buttons.evaluateAll(items => items.map(n =>
    ({ name: n.querySelector('b').textContent, id: n.dataset.node ?? n.dataset.device })));
  const ids = names.map(name => {
    const node = nodes.find(n => n.name === name);
    assert.ok(node, 'Missing node ' + name);
    return node.id;
  });
  const pairs = await moving(page, edges(ids));
  if (!demo) {
    assert.ok(!pairs.includes('72>43'), 'Blocked STP connection animated');
    if (full) {
      assert.equal(await page.locator('.node[data-node="51"] .dot.offline').count(), 1);
      assert.ok(!pairs.includes('83>51'), 'Offline AP animated');
      assert.ok(!pairs.includes('43>17'), 'Down connection animated');
    }
  }

  const index = nodes.findIndex(node => node.id === ids.at(-1));
  await buttons.nth(index).hover();
  await highlighted(page, ids);
  await page.mouse.move(1, 1);
  await highlighted(page, []);
  // Move into the leaf via keyboard independently of the pointer.
  await buttons.nth(index - 1).focus();
  await page.keyboard.press('Tab');
  assert.ok(await buttons.nth(index).evaluate(node => document.activeElement === node));
  await highlighted(page, ids);
  await page.focus('input[type=search]');
  await highlighted(page, []);
  if (full) await pauseAndResume(page);
  if (!demo && full) {
    const scale = page.locator('[data-zoom=reset]');
    const before = await scale.innerText();
    await page.click('[data-zoom=in]');
    assert.notEqual(await scale.innerText(), before);
    await moving(page, edges(ids));
    await buttons.nth(index).hover();
    await highlighted(page, ids);
    await page.click('[data-zoom=fit]');
  }
  await reduced(page);
  await moving(page, edges(ids));
}

async function check(browser, demo) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, offline: true, reducedMotion: 'no-preference' });
  let errors = [], calls = [];
  page.setDefaultTimeout(5000);
  if (demo) {
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    page.on('websocket', socket => errors.push(socket.url()));
    await page.route(/^https?:\/\//, route => { errors.push(route.request().url()); return route.abort(); });
    await page.goto(url);
  } else {
    ({ calls, errors } = await openMap(page, { windows: browser.browserType() === chromium, network }));
    // openMap freezes timers for snapshots. Resume animation frames here.
    await page.clock.resume();
  }
  await route(page, demo, false);
  await page.click('.topology .heading [data-page=topology]');
  await page.waitForSelector('.topology.large');
  await route(page, demo, true);
  await page.click('nav [data-page=devices]');
  assert.equal(await page.innerText('h1'), 'Dispositivi');
  assert.equal(await page.locator('.map-flow').count(), 0);
  assert.equal(await page.evaluate(() => document.getAnimations().some(a =>
    a.effect?.target?.classList?.contains('map-flow'))), false);
  assert.deepEqual(calls, [], 'Map interactions should only use cached data');
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
    try {
      await check(browser, false);
      await check(browser, true);
      console.log('OK ' + engine.name() + ' · map motion, routes, keyboard, zoom, reduced motion and demo');
    } finally { await browser.close(); }
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
