'use strict';

const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');

const read = file => readFileSync(join(__dirname, file), 'utf8');
const windows = read('windows/ControlCenter.csproj').match(/<Version>([^<]+)<\/Version>/)?.[1];

test('the login, Windows and macOS report the same version', () => {
  assert.match(windows, /^\d+\.\d+\.\d+$/);
  const ui = read('ui/index.html').match(/id="version">([^<]+)</)?.[1];
  assert.equal(ui, 'v' + windows);
  assert.match(read('ui/index.html'), /id="version">v[^<]+<\/span>\s*<span class="beta">BETA<\/span>/);
  assert.equal(read('macos-dotnet/ControlCenter.csproj').match(/<Version>([^<]+)<\/Version>/)?.[1], windows);
  const mac = read('macos/Info.plist');
  for (const key of ['CFBundleShortVersionString', 'CFBundleVersion']) {
    const value = mac.match(new RegExp('<key>' + key + '</key>\\s*<string>([^<]+)</string>'))?.[1];
    assert.equal(value, windows, key);
  }
  assert.ok(read('LEGGIMI.md').split(/\r?\n/)[0] === '# MikroTik Control Center Desktop v' + windows);
});

const inRepository = ['../frontend', '../backend', '../.git'].some(dir => existsSync(join(__dirname, dir)));
test('desktop matches the service release', { skip: inRepository ? false : 'standalone desktop sources' }, () => {
  assert.equal(windows, JSON.parse(read('../backend/package.json')).version);
  assert.equal(windows, JSON.parse(read('../frontend/package.json')).version);
  const label = read('../frontend/src/version.ts').match(/APP_VERSION\s*=\s*['"]([^'"]+)/)?.[1];
  assert.equal(label, 'v' + windows);
});
