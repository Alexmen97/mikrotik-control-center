'use strict';

// Use the bundler already installed by the web frontend. No build tool or
// TypeScript loader is shipped with the two desktop apps.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const frontend = require.resolve('../frontend/package.json');
const { rolldown } = createRequire(frontend)('rolldown');
const root = path.dirname(frontend);
const utils = path.join(root, 'src', 'utils');
const outputFile = path.join(__dirname, 'ui', 'topology-graph.js');

async function bundleGraph() {
  // An in-memory entry exports the graph builder and its grid size. TypeScript imports
  // resolve next to the original web sources, including future local helpers.
  const entry = path.join(utils, 'desktop-topology.js');
  const bundle = await rolldown({
    cwd: root,
    input: entry,
    platform: 'browser',
    plugins: [{
      name: 'desktop-topology',
      resolveId(id) { if (id === entry) return entry; },
      load(id) {
        if (id === entry) return `
          import { buildTopologyGraph, SLOT_W, ROW_H } from './topologyGraph';
          export default { buildTopologyGraph, SLOT_W, ROW_H };
        `;
      },
    }],
  });
  try {
    const { output } = await bundle.generate({
      format: 'iife',
      name: 'webTopology',
      exports: 'default',
      banner: '// Generated from frontend/src/utils/topologyGraph.ts by node desktop/build-topology.cjs. Do not edit.',
      footer: 'if (typeof module !== "undefined") module.exports = webTopology;',
    });
    assert.equal(output.length, 1, 'Expected one standalone script');
    const [chunk] = output;
    assert.equal(chunk.type, 'chunk');
    assert.deepEqual([...chunk.imports, ...chunk.dynamicImports], [], 'Unexpected runtime dependency');
    for (const id of chunk.moduleIds) {
      assert.ok(id === entry || (path.dirname(id) === utils && id.endsWith('.ts')), 'Unexpected source ' + id);
    }
    assert.doesNotMatch(chunk.code, /\b(?:eval|Function|import|require)\s*\(/);
    return chunk.code.replace(/\r\n/g, '\n');
  } finally {
    await bundle.close();
  }
}

function checkFixture() {
  const { buildTopologyGraph, SLOT_W, ROW_H } = require('./ui/topology-graph.js');
  assert.ok([SLOT_W, ROW_H].every(n => Number.isFinite(n) && n > 0));
  // Both ends report the same cable. Their spanning-tree roles should resolve
  // to a single edge, with the two switches occupying distinct map positions.
  const graph = buildTopologyGraph({
    devices: [82, 4].map(id => ({
      id, name: 'Switch ' + id, ip_address: '192.0.2.' + id, device_type: 'switch', status: 'online',
    })),
    links: [
      { id: 1, link_type: 'lldp', from_device_id: 82, from_interface: 'ether2',
        to_device_id: 4, to_interface: 'sfp1', stp_role: 'designated' },
      { id: 2, link_type: 'lldp', from_device_id: 4, from_interface: 'sfp1',
        to_device_id: 82, to_interface: 'ether2', stp_role: 'root' },
    ],
    externalNodes: [], bridges: [], upstreams: [], nodes: [], handLinks: [],
    clients: null, expandedClients: new Set(),
  });
  assert.deepEqual(graph.nodes.map(n => n.id).sort(), ['4', '82']);
  assert.ok(graph.nodes.every(n => Number.isFinite(n.x) && Number.isFinite(n.y)));
  assert.equal(new Set(graph.nodes.map(n => [n.x, n.y].join(','))).size, 2);
  assert.deepEqual(graph.edges.map(e => [e.source, e.target, e.label, e.role]), [['82', '4', 'ether2 ↔ sfp1', 'root']]);
}

async function main() {
  const check = process.argv[2] === '--check';
  if (process.argv.length !== (check ? 3 : 2)) throw new Error('Usage: node desktop/build-topology.cjs [--check]');
  const code = await bundleGraph();
  if (check) {
    if (!fs.existsSync(outputFile) || fs.readFileSync(outputFile, 'utf8') !== code) {
      throw new Error('Missing or outdated topology bundle. Run node desktop/build-topology.cjs');
    }
  } else {
    fs.writeFileSync(outputFile, code);
  }
  checkFixture();
  console.log((check ? 'Verified' : 'Generated') + ' desktop/ui/topology-graph.js · topology fixture OK');
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
