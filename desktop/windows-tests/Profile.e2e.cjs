'use strict';

// Run after publishing Windows. All data, including WebView2's own state,
// is isolated from the interactive user's profile. Only loopback is used.
const { execFileSync, spawn } = require('node:child_process');
const { X509Certificate } = require('node:crypto');
const fs = require('node:fs');
const https = require('node:https');
const path = require('node:path');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const { chromium } = require('playwright');

const desktop = path.join(__dirname, '..');
const version = fs.readFileSync(path.join(desktop, 'windows/ControlCenter.csproj'), 'utf8').match(/<Version>([^<]+)<\/Version>/)[1];
const exe = path.join(desktop, 'dist', version, 'Windows-x64', 'MikroTik Control Center - Companion.exe');
const bin = path.join(__dirname, 'bin');
fs.mkdirSync(bin, {recursive:true});
const profile = fs.mkdtempSync(path.join(bin, 'profile-'));
const stored = path.join(profile, 'MikroTik Control Center', 'server.dat');
const gitSSL = path.join(process.env.ProgramFiles, 'Git/usr/bin/openssl.exe');
const ssl = fs.existsSync(gitSSL) ? gitSSL : 'openssl';

function identity() {
  const keyFile = path.join(profile, 'temporary.pem');
  try {
    const cert = execFileSync(ssl, ['req', '-newkey', 'rsa:2048', '-nodes', '-x509', '-sha256',
      '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost',
      '-keyout', keyFile], { stdio: ['ignore', 'pipe', 'pipe'] });
    return { cert, key: fs.readFileSync(keyFile) };
  } finally { fs.rmSync(keyFile, {force:true}); }
}

async function launch(check, ready = '#server:enabled') {
  const webview = fs.mkdtempSync(path.join(profile, 'wv-'));
  const child = spawn(exe, [], { windowsHide: true, env: { ...process.env,
    LOCALAPPDATA: profile, WEBVIEW2_USER_DATA_FOLDER: webview,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=0 --disable-background-networking --disable-component-update',
  }});
  let browser;
  try {
    const file = path.join(webview, 'EBWebView/DevToolsActivePort');
    for (let i=0; i<120 && !fs.existsSync(file) && child.exitCode === null; i++) await delay(100);
    const [port, route] = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/);
    browser = await chromium.connectOverCDP('ws://127.0.0.1:' + port + route, { timeout: 5000 });
    const ctx = browser.contexts()[0];
    const page = ctx.pages()[0] || await ctx.waitForEvent('page', {timeout: 5000});
    page.setDefaultTimeout(7500);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.waitForSelector(ready);
    assert.equal(await page.inputValue('#password'), '');
    await check(page);
    assert.deepEqual(errors, []);
  } finally {
    if (browser) await browser.close().catch(()=>{});
    if (child.exitCode === null) {
      const closed = once(child, 'exit');
      child.kill();
      await closed;
    }
  }
}

async function checkTheme(page, mode, colors) {
  const expected = mode === 'system' ? colors : mode;
  await page.emulateMedia({ colorScheme: colors });
  await page.waitForFunction(([choice, palette]) => {
    const root = document.documentElement;
    return root.dataset.themeMode === choice && root.dataset.theme === palette &&
      getComputedStyle(root).colorScheme === palette;
  }, [mode, expected]);
}

async function savedPreference(name, mode) {
  const file = path.join(profile, 'MikroTik Control Center', name + '.txt');
  for (let i=0; i<50; i++) {
    if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === mode) return;
    await delay(50);
  }
  assert.fail(name + ' preference was not saved');
}

async function chooseTheme(page, mode) {
  await page.click('#offline');
  await page.click('[data-page="settings"]');
  await page.click('[data-theme-choice="' + mode + '"]');
  await page.waitForSelector('[data-theme-choice="' + mode + '"][aria-pressed=true]');
  await savedPreference('theme', mode);
}

async function run() {
  assert.ok(fs.existsSync(exe), 'Publish the Windows build first.');
  const first = identity();
  const pin = new X509Certificate(first.cert).fingerprint256.replaceAll(':', '');
  const requests = [];
  const trafficReads = [];
  const trafficPath = '/api/metrics/device/82/interfaces';
  const overviewPaths = ['/api/devices', '/api/clients', '/api/events', '/api/metrics/resources/latest', '/api/topology'];
  const readTimes = new Map([...overviewPaths, '/api/backups', trafficPath].map(key => [key, []]));
  let connections = 0;
  let validLogins = 0;
  let denyPassword = false;
  const signedIn = {token:'test-token', user:{username:'viewer', role:'viewer', must_change_password:false}};
  const router = { id:82, name:'Test router', ip_address:'127.0.0.1', device_type:'router', status:'online' };
  const responses = {
    '/api/auth/login': signedIn,
    '/api/auth/totp/verify': signedIn,
    '/api/auth/logout': {},
    '/api/devices': [router],
    '/api/clients': {clients:[], total:0}, '/api/events': {events:[]},
    '/api/backups': [], '/api/metrics/resources/latest': {devices:{82:{cpu_load:12}}},
    '/api/topology': {devices:[router],links:[]},
  };
  const server = https.createServer(first, (req,res) => {
    const key = req.url.split('?')[0];
    requests.push(key);
    if (readTimes.has(key)) {
      assert.equal(req.method, 'GET');
      assert.equal(req.headers.authorization, 'Bearer test-token');
      readTimes.get(key).push(performance.now());
    }
    let text = '';
    req.on('data', chunk => { text += chunk; });
    req.on('end', () => {
      if (key === '/api/auth/login') {
        const body = JSON.parse(text);
        assert.deepEqual(Object.keys(body).sort(), ['password', 'username']);
        assert.ok(body.username === 'viewer' && body.password === 'dummy-password');
        validLogins++;
      }
      const denied = key === '/api/auth/login' && denyPassword;
      if (key === trafficPath) {
        trafficReads.push(req.url);
        responses[key] = { interfaces: [{ name:'wan + uplink', points:[
          { time: new Date(Date.now() - 60000).toISOString(), rx_bps: 1e6, tx_bps: 2e6 },
          { time: new Date().toISOString(), rx_bps: trafficReads.length * 3e6, tx_bps: 4e6 },
        ] }] };
      }
      res.writeHead(denied ? 401 : key in responses ? 200 : 404, {'Content-Type':'application/json', Connection:'close'});
      res.end(JSON.stringify(denied ? {} : responses[key] ?? {}));
    });
  });
  server.on('connection', () => connections++);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'https://127.0.0.1:' + server.address().port;
  const signIn = async page => {
    await page.fill('#username', 'viewer');
    await page.fill('#password', 'dummy-password');
    await page.click('#submit');
  };
  const restored = async (page, remembered = false, auto = false) => {
    assert.equal(await page.inputValue('#server'), origin);
    assert.equal(await page.isChecked('#local-cert'), true);
    assert.equal((await page.textContent('#fingerprint')).replace(/\s/g, ''), pin);
    assert.equal(await page.innerText('#submit'), 'Accedi');
    assert.equal(await page.isChecked('#remember-credentials'), remembered);
    assert.equal(await page.isChecked('#auto-login'), auto);
    assert.equal(await page.isEnabled('#auto-login'), remembered);
    assert.equal(await page.inputValue('#password'), '');
    if (remembered) {
      assert.equal(await page.inputValue('#username'), 'viewer');
      assert.equal(await page.getAttribute('#password', 'placeholder'), 'Password salvata');
      assert.equal(await page.innerText('#reveal'), 'Cambia');
    }
  };
  try {
    await launch(async page => {
      assert.equal(await page.inputValue('#server'), '');
      assert.equal(await page.inputValue('#username'), '');
      assert.equal(await page.isChecked('#remember-credentials'), false);
      assert.equal(await page.isEnabled('#auto-login'), false);
      await page.fill('#server', origin);
      await page.check('#local-cert');
      await page.waitForSelector('#cert-info');
      assert.equal(await page.innerText('#submit'), 'Fidati e accedi');
      assert.equal((await page.textContent('#fingerprint')).replace(/\s/g, ''), pin);
      assert.equal(fs.existsSync(stored), false);
      assert.deepEqual(requests, []);
      await signIn(page);
      await page.waitForSelector('#window');
      await page.waitForSelector('.plot');
      assert.equal(await page.innerText('.rates .down b'), '3,0');
      const overview = () => {
        const values = selector => [...document.querySelectorAll(selector)].map(el => el.textContent.trim());
        return {
          kpis: values('.stats .stat-body strong').map(value => value.replace(/\s+/g, '')),
          cpu: values('.device-grid.row .usage'),
          nodes: [...document.querySelectorAll('.topology .tree .node[data-node]')].map(node =>
            [node.dataset.node, node.getAttribute('data-parent'), node.querySelector('b').textContent]),
        };
      };
      const firstReads = ['/api/auth/login', ...overviewPaths, '/api/backups', trafficPath];
      assert.deepEqual([...requests].sort(), [...firstReads].sort());
      assert.deepEqual(await page.evaluate(overview), {
        kpis:['1/1','0','0','0'], cpu:['12%'], nodes:[['82',null,'Test router']],
      });
      const initial = { ...responses };
      const ap = { id:94, name:'Test AP', ip_address:'127.0.0.2', device_type:'wireless_ap', status:'online' };
      Object.assign(responses, {
        '/api/devices': [router, ap],
        '/api/clients': {clients:[
          {device_id:82, mac_address:'02:00:00:00:00:01', client_type:'wired', active:true},
          {device_id:94, mac_address:'02:00:00:00:00:02', client_type:'wireless', active:true},
        ], total:2},
        '/api/events': {events:[{device_id:94, message:'Test AP online'}]},
        '/api/metrics/resources/latest': {devices:{82:{cpu_load:31}, 94:{cpu_load:7}}},
        '/api/topology': {devices:[router, ap], links:[
          {from_device_id:82, to_device_id:94, from_interface:'ether3', to_interface:'ether1'},
        ]},
      });
      await page.hover('.plot');
      await page.waitForSelector('.probe:not([hidden])');
      // Independent WebView2 timers can finish in either order. Never click Refresh.
      await page.waitForFunction(() => document.querySelector('.rates .down b')?.textContent === '6,0' &&
        document.querySelector('.topology .tree .node[data-node="94"][data-parent="82"]'), undefined, {timeout: 18000});
      assert.deepEqual(await page.evaluate(overview), {
        kpis:['2/2','2','1','1'], cpu:['31%','7%'], nodes:[['82',null,'Test router'],['94','82','Test AP']],
      });
      assert.match(await page.getAttribute('.topology [data-node="82"]', 'title'), /\bether3\b/);
      assert.match(await page.getAttribute('.topology [data-node="94"]', 'title'), /\bether1\b/);
      assert.equal(await page.isVisible('.probe'), true);
      assert.deepEqual(trafficReads, [trafficPath+'?range=1h', trafficPath+'?range=1h&ifaces=wan%20%2B%20uplink']);
      assert.deepEqual([...requests].sort(), [...firstReads, ...overviewPaths, trafficPath].sort());
      assert.equal(readTimes.get('/api/backups').length, 1, 'Overview must not poll backups');
      for (const key of [...overviewPaths, trafficPath]) {
        const [start, next] = readTimes.get(key);
        assert.ok(next - start >= 9000, key + ' refreshed too early');
      }
      await page.click('.topology [data-page="topology"]');
      assert.equal(await page.innerText('.topology.large h2'), 'Mappa della rete');
      const child = page.locator('.topology.large .tree .node[data-node="94"][data-parent="82"]');
      assert.equal(await child.locator('small').textContent(), ap.ip_address);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await child.hover();
      const flow = page.locator('.map-flow.on-route[data-a="82"][data-b="94"]');
      await flow.waitFor({ state: 'attached' });
      assert.ok(await flow.evaluate(async line => {
        const start = getComputedStyle(line).strokeDashoffset;
        for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
        return start !== getComputedStyle(line).strokeDashoffset;
      }), 'The highlighted SVG must be moving in WebView2');
      await child.click();
      assert.equal(await page.innerText('dialog[open] h2'), ap.name);
      assert.equal(await page.getAttribute('dialog [data-traffic]', 'data-traffic'), String(ap.id));
      await page.keyboard.press('Escape');
      for (const section of ['devices','clients']) {
        await page.click(`nav [data-page="${section}"]`);
        await page.waitForFunction(() => document.querySelectorAll('main .row-seen').length === 2);
        assert.ok(await page.locator('main .row').evaluateAll(rows => rows.every(row =>
          getComputedStyle(row).opacity === '1' && getComputedStyle(row).transform === 'none')));
      }
      assert.deepEqual([...requests].sort(), [...firstReads, ...overviewPaths, trafficPath].sort());
      Object.assign(responses, initial, {'/api/devices': [], '/api/topology': {devices:[], links:[]}});
      console.log('OK native overview and traffic update after 10s · loopback HTTPS · KPIs · CPU · animated map and lists · filtered interface · visible probe');
      assert.ok(fs.existsSync(stored));
    });
    let count = connections;
    const serverOnly = fs.readFileSync(stored);
    responses['/api/auth/login'] = {requires_totp:true, totp_token:'temporary-challenge'};
    await launch(async page => {
      await restored(page);
      assert.equal(await page.inputValue('#username'), '');
      assert.equal(connections, count);
      await page.check('#remember-credentials');
      await page.check('#auto-login');
      await signIn(page);
      await page.waitForSelector('#otp');
      assert.deepEqual(fs.readFileSync(stored), serverOnly, 'Profile changed before TOTP confirmation');
      await page.fill('#otp', '123456');
      await page.click('#submit');
      await page.waitForSelector('#window');
      assert.ok(!fs.readFileSync(stored).includes('dummy-password'));
    });
    await launch(async page => {
      assert.equal(validLogins, 3);
      assert.equal(await page.inputValue('#otp'), '');
      await page.click('#back');
      await page.waitForSelector('#server:enabled');
      await restored(page, true, true);
      assert.equal(validLogins, 3);
    }, '#otp:enabled');
    responses['/api/auth/login'] = signedIn;
    const signOut = async page => {
      await page.click('#demo');
      await page.click('dialog [data-logout]');
      await page.waitForSelector('#server:enabled');
    };
    const setAuto = async (page, enabled) => {
      const before = connections;
      await page.setChecked('#auto-login', enabled);
      await page.waitForSelector('#auto-login:enabled');
      await restored(page, true, enabled);
      assert.equal(connections, before, 'Toggling the preference contacted the console');
    };
    await launch(async page => {
      assert.equal(validLogins, 4);
      await signOut(page);
      await restored(page, true, true);
      await setAuto(page, false);
      assert.equal(validLogins, 4);
    }, '#window');
    count = connections;
    await launch(async page => {
      await restored(page, true);
      assert.equal(connections, count);
      await page.click('#submit');
      await page.waitForSelector('#window');
      await signOut(page);
      await restored(page, true);
      await setAuto(page, true);
    });
    assert.equal(validLogins, 5);
    assert.equal(requests.at(-1), '/api/auth/logout');
    denyPassword = true;
    await launch(async page => {
      assert.equal(validLogins, 6);
      assert.equal(await page.isChecked('#auto-login'), false);
      assert.match(await page.innerText('#login-error'), /disattivato/);
    }, '#login-error');
    denyPassword = false;
    count = connections;
    await launch(async page => {
      await restored(page, true);
      assert.equal(connections, count);
      await setAuto(page, true);
    });
    const before = requests.length;
    const saved = fs.readFileSync(stored);
    server.setSecureContext(identity());
    count = connections;
    await launch(async page => {
      await restored(page, true, true);
      assert.match(await page.innerText('#login-error'), /certificato/i);
      assert.ok(connections > count);
      assert.equal(requests.length, before, 'HTTP request reached changed certificate');
      assert.deepEqual(fs.readFileSync(stored), saved);
      await page.uncheck('#remember-credentials');
      await page.waitForSelector('#submit:enabled');
      await restored(page);
    }, '#login-error');
    await launch(async page => {
      await restored(page);
      assert.equal(await page.inputValue('#username'), '');
      await page.click('#forget-server');
      await page.waitForSelector('#forget-server', {state:'hidden'});
      assert.equal(fs.existsSync(stored), false);
    });
    await launch(async page => {
      assert.equal(await page.inputValue('#server'), '');
      assert.equal(await page.inputValue('#username'), '');
      assert.equal(await page.isChecked('#remember-credentials'), false);
      assert.equal(await page.isChecked('#local-cert'), false);
      assert.equal(requests.length, before);
      await checkTheme(page, 'system', 'dark');
      await checkTheme(page, 'system', 'light');
      await chooseTheme(page, 'dark');
      await checkTheme(page, 'dark', 'light');
    });
    await launch(async page => {
      await checkTheme(page, 'dark', 'light');
      await chooseTheme(page, 'system');
      await checkTheme(page, 'system', 'light');
      await checkTheme(page, 'system', 'dark');
      await checkTheme(page, 'system', 'light');
      assert.equal(await page.getAttribute('[data-theme-choice=system]', 'aria-pressed'), 'true');
    });
    await launch(async page => {
      await checkTheme(page, 'system', 'dark');
      await checkTheme(page, 'system', 'light');
      assert.equal(fs.existsSync(stored), false);
      assert.equal(requests.length, before);
    });
    await launch(async page => {
      assert.equal(await page.inputValue('#login-language'), 'it');
      assert.equal(await page.innerText('#welcome .beta'), 'BETA');
      await page.selectOption('#login-language', 'en');
      await savedPreference('language', 'en');
    });
    await launch(async page => {
      assert.equal(await page.inputValue('#login-language'), 'en');
      assert.equal(await page.innerText('#login-title'), 'Sign in to the console');
      await page.click('#offline');
      await page.click('[data-page="settings"]');
      assert.equal(await page.innerText('#window .beta'), 'BETA');
      assert.equal(await page.inputValue('#settings-language'), 'en');
      await page.selectOption('#settings-language', 'it');
      await savedPreference('language', 'it');
      assert.equal(await page.getAttribute('html', 'lang'), 'it');
      assert.equal(requests.length, before);
    });
    console.log('OK Windows · 14 launches · TOTP · automatic and manual login · logout · 401 · rotation blocked · forgotten · live and persisted theme and language · BETA');
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

run().finally(async () => {
  const directory = fs.realpathSync(profile);
  if (path.dirname(directory) !== fs.realpathSync(bin) || !/^profile-[a-zA-Z0-9]{6}$/.test(path.basename(directory)))
    throw new Error('Unexpected temporary profile path');
  await fs.promises.rm(directory, { recursive:true, maxRetries:10, retryDelay:200 });
}).catch(e => { console.error(e); process.exitCode = 1; });
