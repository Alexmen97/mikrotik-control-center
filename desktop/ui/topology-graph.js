// Generated from frontend/src/utils/topologyGraph.ts by node desktop/build-topology.cjs. Do not edit.
var webTopology = (function() {
	// src/utils/stpRoot.ts
	/** Bridge ids are compared case-insensitively; RouterOS is inconsistent about MAC case. */
	const norm = (id) => (id || "").trim().toLowerCase();
	/**
	* Resolve the root for one component.
	*
	* `componentDeviceIds` are the managed devices in this component, as strings.
	*/
	function resolveStpRoot(componentDeviceIds, bridges) {
		const inComponent = new Set(componentDeviceIds);
		const local = bridges.filter((b) => inComponent.has(String(b.device_id)));
		if (local.length === 0) return {
			deviceId: null,
			confidence: "unknown",
			rootBridgeId: null
		};
		const claims = local.filter((b) => b.root_bridge === true);
		if (claims.length === 1) return {
			deviceId: String(claims[0].device_id),
			confidence: "reported",
			rootBridgeId: claims[0].bridge_id
		};
		const pointedAt = new Set(local.map((b) => norm(b.root_bridge_id)).filter(Boolean));
		if (claims.length > 1) {
			const votes = (c) => local.filter((b) => b !== c && norm(b.root_bridge_id) === norm(c.bridge_id)).length;
			const chosen = [...claims].sort((a, b) => votes(b) - votes(a))[0];
			const agreed = votes(chosen) > 0;
			return {
				deviceId: String(chosen.device_id),
				confidence: agreed ? "reported" : "matched",
				rootBridgeId: chosen.bridge_id
			};
		}
		for (const target of pointedAt) {
			const owner = local.find((b) => norm(b.bridge_id) === target);
			if (owner) return {
				deviceId: String(owner.device_id),
				confidence: "matched",
				rootBridgeId: owner.bridge_id
			};
		}
		const external = [...pointedAt][0];
		if (external) return {
			deviceId: null,
			confidence: "external",
			rootBridgeId: local.find((b) => norm(b.root_bridge_id) === external)?.root_bridge_id ?? null
		};
		return {
			deviceId: null,
			confidence: "unknown",
			rootBridgeId: null
		};
	}
	// src/utils/topologyLayout.ts
	const DEFAULT_LAYOUT = {
		maxRow: 24,
		leafRow: 6,
		shelfGap: .45,
		aspect: 2,
		slotToRow: 1.6
	};
	/**
	* Deal boxes onto `shelves` rows so the rows come out as even as possible: each
	* box, widest first, goes on the row that is shortest so far. Within a row the
	* boxes keep their original order, and each row is centred in the block.
	*/
	function packInto(items, shelves, hGap, vGap) {
		const k = Math.max(1, Math.min(shelves, items.length));
		const rows = Array.from({ length: k }, () => ({
			idx: [],
			w: 0,
			h: 0
		}));
		const byWidth = items.map((b, i) => i).sort((a, b) => items[b].w - items[a].w || a - b);
		for (const i of byWidth) {
			let target = rows[0];
			for (const r of rows) if (r.w < target.w - 1e-9) target = r;
			target.w += (target.idx.length ? hGap : 0) + items[i].w;
			target.h = Math.max(target.h, items[i].h);
			target.idx.push(i);
		}
		const used = rows.filter((r) => r.idx.length);
		for (const r of used) r.idx.sort((a, b) => a - b);
		const w = Math.max(0, ...used.map((r) => r.w));
		const offsets = new Array(items.length);
		let y = 0;
		used.forEach((r, ri) => {
			let x = (w - r.w) / 2;
			for (const i of r.idx) {
				offsets[i] = {
					x,
					y
				};
				x += items[i].w + hGap;
			}
			y += r.h + (ri < used.length - 1 ? vGap : 0);
		});
		return {
			offsets,
			w,
			h: y
		};
	}
	/**
	* Pack a set of boxes: in one row when it fits within the row limit, otherwise
	* on the fewest even rows that do. Keeping siblings in one row as long as
	* possible reads best: a tree, not a grid. The limit grows with very large sets
	* (hundreds of clients) so the block stays roughly the screen's shape.
	*/
	function pack(items, opts = DEFAULT_LAYOUT, hGap = 0, vGap = opts.shelfGap) {
		const total = items.reduce((s, b) => s + b.w, 0) + hGap * Math.max(0, items.length - 1);
		const area = items.reduce((s, b) => s + (b.w + hGap) * b.h, 0);
		const widest = Math.max(0, ...items.map((b) => b.w));
		const leavesOnly = items.every((b) => b.h <= 1 && !b.branch);
		const limit = Math.max(leavesOnly ? opts.leafRow : opts.maxRow, widest, Math.ceil(Math.sqrt(area * opts.aspect / opts.slotToRow)));
		if (items.length <= 1 || total <= limit) return {
			...packInto(items, 1, hGap, vGap),
			shelves: 1
		};
		for (let k = 2; k <= items.length; k++) {
			const p = packInto(items, k, hGap, vGap);
			if (p.w <= limit + 1e-9) return {
				...p,
				shelves: k
			};
		}
		return {
			...packInto(items, items.length, hGap, vGap),
			shelves: items.length
		};
	}
	/**
	* Lay out one tree rooted at `rootId`. `children` must describe a tree; the
	* caller derives it by a breadth-first walk, so a node reached twice keeps the
	* first parent that found it and cycles are safe.
	*/
	function layoutTree(rootId, children, opts = DEFAULT_LAYOUT, sizeOf = () => ({
		w: 1,
		h: 1
	})) {
		const box = /* @__PURE__ */ new Map();
		/** Children in packing order, with their offsets inside the parent's block. */
		const plan = /* @__PURE__ */ new Map();
		const measure = (id, seen) => {
			seen.add(id);
			const kids = (children.get(id) || []).filter((k) => !seen.has(k));
			if (!kids.length) {
				const b = { ...sizeOf(id) };
				box.set(id, b);
				return b;
			}
			kids.forEach((k) => measure(k, seen));
			const order = [...kids].sort((a, b) => box.get(b).h - box.get(a).h || box.get(b).w - box.get(a).w);
			const packed = pack(order.map((k) => box.get(k)), opts);
			plan.set(id, {
				order,
				offsets: packed.offsets,
				blockW: packed.w
			});
			const own = sizeOf(id);
			const b = {
				w: Math.max(own.w, packed.w),
				h: own.h + packed.h,
				branch: true
			};
			box.set(id, b);
			return b;
		};
		const root = measure(rootId, /* @__PURE__ */ new Set());
		const positions = /* @__PURE__ */ new Map();
		const place = (id, left, top) => {
			const b = box.get(id);
			const own = sizeOf(id);
			positions.set(id, {
				x: left + (b.w - own.w) / 2,
				y: top
			});
			const p = plan.get(id);
			if (!p) return;
			const inset = (b.w - p.blockW) / 2;
			p.order.forEach((k, i) => place(k, left + inset + p.offsets[i].x, top + own.h + p.offsets[i].y));
		};
		place(rootId, 0, 0);
		return {
			positions,
			widthSlots: root.w,
			heightRows: root.h
		};
	}
	/**
	* Lay out several trees and a set of unconnected nodes together, packed into
	* shelves so a fleet of many separate segments doesn't become one long row.
	* The unconnected nodes go last, as one block.
	*/
	function layoutForest(trees, loose, opts = DEFAULT_LAYOUT, gap = {
		h: .6,
		v: .8
	}, sizeOf = () => ({
		w: 1,
		h: 1
	})) {
		const parts = trees.map((t) => {
			const r = layoutTree(t.rootId, t.children, opts, sizeOf);
			return {
				result: r,
				box: {
					w: r.widthSlots,
					h: r.heightRows
				}
			};
		});
		if (loose.length) {
			const packed = pack(loose.map(() => ({
				w: 1,
				h: 1
			})), opts);
			const positions = new Map(loose.map((id, i) => [id, packed.offsets[i]]));
			parts.push({
				result: {
					positions,
					widthSlots: packed.w,
					heightRows: packed.h
				},
				box: {
					w: packed.w,
					h: packed.h
				}
			});
		}
		const packed = pack(parts.map((p) => p.box), opts, gap.h, gap.v);
		const positions = /* @__PURE__ */ new Map();
		parts.forEach((p, i) => {
			const o = packed.offsets[i];
			for (const [id, pos] of p.result.positions) positions.set(id, {
				x: o.x + pos.x,
				y: o.y + pos.y
			});
		});
		return {
			positions,
			widthSlots: packed.w,
			heightRows: packed.h
		};
	}
	// src/utils/topologyPorts.ts
	/** RouterOS interface types. */
	const LOGICAL_TYPES = /* @__PURE__ */ new Set([
		"vlan",
		"vrrp",
		"bridge",
		"bond",
		"loopback",
		"veth",
		"macvlan",
		"mac-vlan"
	]);
	const TUNNEL_TYPE = /tunnel|^(wg|eoip|eoipv6|l2tp|pptp|sstp|ovpn|pppoe|vxlan|vpls|zerotier|6to4)/i;
	/**
	* Names, for a port whose type isn't known: the far end's, or another
	* vendor's (Cisco's Vlan10, Po15, Tunnel0). A letter may not follow the
	* prefix, so "port1" isn't a port-channel and "green" isn't GRE.
	*/
	const LOGICAL_NAME = /^(vlan|vrrp|bridge|br|bond|port-?channel|po|lo|loopback|svi|vif)(?![a-z])/i;
	const TUNNEL_NAME = /^(wg|wireguard|eoip|eoipv6|gre|gre6|ipip|ipipv6|l2tp|pptp|sstp|ovpn|pppoe|zt|zerotier|vxlan|vpls|tunnel|tun)(?![a-z])/i;
	/** The port in "bridge/sfp28-2", as LLDP gives a bridge port. */
	const portOf = (v) => v.slice(v.lastIndexOf("/") + 1);
	function portKind(name, type) {
		const t = type?.trim().toLowerCase();
		if (t) {
			if (LOGICAL_TYPES.has(t)) return "logical";
			if (TUNNEL_TYPE.test(t)) return "tunnel";
			return "physical";
		}
		const n = portOf(name?.trim() ?? "");
		if (!n) return "physical";
		if (TUNNEL_NAME.test(n)) return "tunnel";
		if (LOGICAL_NAME.test(n)) return "logical";
		return "physical";
	}
	/** A link's kind from its two ends: a tunnel at either end makes a tunnel, then logical, then a cable. */
	function linkKind(...ends) {
		if (ends.includes("tunnel")) return "tunnel";
		if (ends.includes("logical")) return "logical";
		return "physical";
	}
	// src/utils/topologyTiers.ts
	/** Router, then switch, then anything else: the order tops are chosen in, as on the server. */
	function deviceTier(type) {
		return type === "router" ? 0 : type === "switch" ? 1 : 2;
	}
	/**
	* The map node each device goes up to, by map node id. A way up to something
	* not on the map is dropped. Where ways up form a loop (two switches with no
	* root port, each choosing the other), the one that `before` puts first is
	* taken out of it and has none.
	*/
	function wayUpParents(waysUp, farEnd, onMap, before, linked = () => true) {
		const parent = /* @__PURE__ */ new Map();
		for (const w of waysUp) {
			const id = String(w.deviceId);
			const up = w.upstreamDeviceId != null ? String(w.upstreamDeviceId) : w.viaLinkId != null ? farEnd.get(w.viaLinkId) : void 0;
			if (up && up !== id && onMap(id) && onMap(up) && linked(id, up)) parent.set(id, up);
		}
		const done = /* @__PURE__ */ new Set();
		for (const start of [...parent.keys()]) {
			const path = [];
			const onPath = /* @__PURE__ */ new Set();
			let cur = start;
			while (cur !== void 0 && !done.has(cur) && !onPath.has(cur)) {
				path.push(cur);
				onPath.add(cur);
				cur = parent.get(cur);
			}
			if (cur !== void 0 && onPath.has(cur)) {
				const top = [...path.slice(path.indexOf(cur))].sort(before)[0];
				parent.delete(top);
			}
			for (const p of path) done.add(p);
		}
		return parent;
	}
	/**
	* The devices to draw on the top row of one part of the map: those with no way
	* up, of the highest tier among them. Where some of those have devices under
	* them, a lone one with nothing under it (and not a router) isn't a top: it's
	* a device whose uplink discovery didn't find, and goes where it's linked.
	* Empty when no device in the part has a way up to go by.
	*/
	function pickTops(managed, parent, tierOf, before) {
		if (!managed.some((id) => parent.has(id))) return [];
		const free = managed.filter((id) => !parent.has(id));
		if (!free.length) return [];
		const minTier = Math.min(...free.map(tierOf));
		const level = free.filter((id) => tierOf(id) === minTier);
		const hasChildren = new Set(parent.values());
		const leading = level.filter((id) => hasChildren.has(id) || tierOf(id) === 0);
		return (leading.length ? leading : level).sort(before);
	}
	const LR_LAYOUT = {
		...DEFAULT_LAYOUT,
		maxRow: 12,
		leafRow: 8,
		shelfGap: .3,
		aspect: .5,
		slotToRow: 150 / 340
	};
	const nodeId = {
		device: (id) => String(id),
		manual: (id) => `node-${id}`,
		clientGroup: (deviceId) => `clients-${deviceId}`,
		client: (mac) => `client-${mac}`
	};
	/** The map node an end of a hand-drawn link refers to. */
	function endId(end) {
		if (end.kind === "device") return nodeId.device(Number(end.ref));
		if (end.kind === "node") return nodeId.manual(Number(end.ref));
		return String(end.ref);
	}
	/** Node kinds that sit above the network rather than in it. */
	const UPSTREAM_KINDS = /* @__PURE__ */ new Set(["modem", "cloud"]);
	/**
	* Hand-added kinds that are where a network meets the outside, best first. One
	* in a part of the map is its top: the devices' ways up stop at the unmanaged
	* switches the manager can't read, so without it the map had to guess, and put
	* a router hanging off an access switch on top.
	*/
	const EDGE_KINDS = [
		"cloud",
		"modem",
		"firewall",
		"router"
	];
	/** The undrawn root over two or more devices that share the top row. */
	const VIRTUAL_TOP = "__top-";
	function buildTopologyGraph(input) {
		const { devices, links, bridges, upstreams, nodes, handLinks, clients } = input;
		const deviceIds = new Set(devices.map((d) => nodeId.device(d.id)));
		let externalNodes = [...input.externalNodes];
		const seenExt = new Set(externalNodes.map((e) => e.id));
		for (const hl of handLinks) for (const end of [hl.a, hl.b]) if (end.kind === "external" && !seenExt.has(String(end.ref))) {
			seenExt.add(String(end.ref));
			externalNodes.push({
				id: String(end.ref),
				name: end.name || "Neighbour",
				address: "",
				platform: "",
				mac: "",
				caps: "gone"
			});
		}
		const manualById = new Map(nodes.map((n) => [nodeId.manual(n.id), n]));
		const adj = /* @__PURE__ */ new Map();
		const ensure = (id) => {
			if (!adj.has(id)) adj.set(id, /* @__PURE__ */ new Set());
			return adj.get(id);
		};
		const connect = (a, b) => {
			if (adj.has(a) && adj.has(b) && a !== b) {
				adj.get(a).add(b);
				adj.get(b).add(a);
			}
		};
		for (const d of devices) ensure(nodeId.device(d.id));
		for (const e of externalNodes) ensure(e.id);
		for (const n of nodes) ensure(nodeId.manual(n.id));
		const discovered = links.filter((l) => l.link_type !== "manual");
		const farEnd = /* @__PURE__ */ new Map();
		for (const link of discovered) {
			if (!link.from_device_id) continue;
			let dst = null;
			if (link.to_device_id) dst = nodeId.device(link.to_device_id);
			else if (link.external_id && externalNodes.some((e) => e.id === link.external_id)) dst = link.external_id;
			else {
				const ext = externalNodes.find((e) => link.neighbor_address && e.address === link.neighbor_address || link.neighbor_mac && e.mac === link.neighbor_mac || !link.neighbor_address && !link.neighbor_mac && link.neighbor_identity && e.name === link.neighbor_identity);
				if (ext) dst = ext.id;
			}
			if (dst) farEnd.set(link.id, dst);
		}
		const hidden = input.hidden ?? /* @__PURE__ */ new Set();
		let cables = foldLogical(mergeCables(discovered, farEnd).filter((c) => !hidden.has(c.id)));
		const hostChips = [];
		const hostChipEdges = [];
		/**
		* Hosts in a chip, open or not. They follow their chip: a place saved for
		* one when it had a card of its own (before chips) would put it anywhere,
		* one under the switch and the next across the map.
		*/
		const chipHosts = /* @__PURE__ */ new Set();
		{
			const handEnds = new Set(handLinks.flatMap((hl) => [endId(hl.a), endId(hl.b)]));
			const isHost = new Set(externalNodes.filter((e) => e.host && !input.neighbourOverrides?.[e.id] && !handEnds.has(e.id)).map((e) => e.id));
			const devicesOf = /* @__PURE__ */ new Map();
			for (const c of cables) for (const [host, other] of [[c.target, c.source], [c.source, c.target]]) {
				if (!isHost.has(host)) continue;
				devicesOf.set(host, (devicesOf.get(host) ?? /* @__PURE__ */ new Set()).add(other));
			}
			const under = /* @__PURE__ */ new Map();
			for (const [host, others] of devicesOf) {
				const [only] = [...others];
				if (others.size !== 1 || !deviceIds.has(only)) continue;
				under.set(only, [...under.get(only) ?? [], host]);
			}
			const folded = /* @__PURE__ */ new Set();
			const rerouted = /* @__PURE__ */ new Map();
			for (const [dev, hosts] of under) {
				if (hosts.length < 2) continue;
				const chip = `hosts-${dev}`;
				const open = input.expandedClients.has(chip);
				ensure(chip);
				connect(dev, chip);
				hostChips.push({
					id: chip,
					kind: "clientGroup",
					x: 0,
					y: 0,
					data: {
						deviceId: chip,
						count: hosts.length,
						wireless: 0,
						expanded: open,
						hosts: true
					}
				});
				hostChipEdges.push({
					id: `hostedge-${dev}`,
					kind: "client",
					source: dev,
					target: chip,
					parallel: 0
				});
				for (const h of hosts) {
					chipHosts.add(h);
					if (open) rerouted.set(h, chip);
					else folded.add(h);
				}
			}
			if (folded.size || rerouted.size) {
				cables = cables.filter((c) => !folded.has(c.source) && !folded.has(c.target)).map((c) => {
					const host = rerouted.has(c.target) ? c.target : rerouted.has(c.source) ? c.source : null;
					return host ? {
						...c,
						source: rerouted.get(host),
						target: host
					} : c;
				});
				for (const h of folded) adj.delete(h);
				externalNodes = externalNodes.filter((e) => !folded.has(e.id));
			}
		}
		for (const c of cables) connect(c.source, c.target);
		for (const hl of handLinks) connect(endId(hl.a), endId(hl.b));
		if (hidden.size) {
			const reached = /* @__PURE__ */ new Set([...cables.flatMap((c) => [c.source, c.target]), ...handLinks.flatMap((hl) => [endId(hl.a), endId(hl.b)])]);
			for (const e of externalNodes) if (!reached.has(e.id)) adj.delete(e.id);
			externalNodes = externalNodes.filter((e) => reached.has(e.id));
		}
		const clientNodes = [];
		const clientEdges = [];
		if (clients) {
			const neighbourOnPort = /* @__PURE__ */ new Map();
			for (const l of discovered) {
				const far = farEnd.get(l.id);
				if (l.from_device_id && l.from_interface && far && !deviceIds.has(far) && adj.has(far)) neighbourOnPort.set(`${l.from_device_id}:${l.from_interface.toLowerCase()}`, far);
			}
			const byDevice = /* @__PURE__ */ new Map();
			for (const c of clients) {
				const dev = nodeId.device(c.deviceId);
				if (!deviceIds.has(dev)) continue;
				const at = (c.behindNeighbour ? neighbourOnPort.get(`${c.deviceId}:${(c.interface ?? "").toLowerCase()}`) : void 0) ?? dev;
				if (!byDevice.has(at)) byDevice.set(at, []);
				byDevice.get(at).push(c);
			}
			for (const [dev, list] of byDevice) {
				const group = nodeId.clientGroup(dev);
				const open = input.expandedClients.has(dev);
				ensure(group);
				connect(dev, group);
				clientNodes.push({
					id: group,
					kind: "clientGroup",
					x: 0,
					y: 0,
					data: {
						deviceId: dev,
						count: list.length,
						wireless: list.filter((c) => c.wireless).length,
						expanded: open
					}
				});
				clientEdges.push({
					id: `cgedge-${dev}`,
					kind: "client",
					source: dev,
					target: group,
					parallel: 0
				});
				if (!open) continue;
				const hang = (parent, members) => {
					for (const c of members) {
						const id = nodeId.client(c.mac);
						ensure(id);
						connect(parent, id);
						clientNodes.push({
							id,
							kind: "client",
							x: 0,
							y: 0,
							data: { ...c }
						});
						clientEdges.push({
							id: `cedge-${c.mac}`,
							kind: "client",
							source: parent,
							target: id,
							parallel: 0,
							label: c.interface ?? void 0
						});
					}
				};
				const byVlan = /* @__PURE__ */ new Map();
				for (const c of list) {
					const k = c.vlan ?? "No VLAN";
					if (!byVlan.has(k)) byVlan.set(k, []);
					byVlan.get(k).push(c);
				}
				if (!input.groupClientsByVlan || byVlan.size < 2) {
					hang(group, list);
					continue;
				}
				const order = [...byVlan.keys()].sort((a, b) => a === "No VLAN" ? 1 : b === "No VLAN" ? -1 : a.localeCompare(b, void 0, { numeric: true }));
				for (const label of order) {
					const members = byVlan.get(label);
					const vg = `${group}:vlan:${label}`;
					const vOpen = input.expandedClients.has(vg);
					ensure(vg);
					connect(group, vg);
					clientNodes.push({
						id: vg,
						kind: "clientGroup",
						x: 0,
						y: 0,
						data: {
							deviceId: vg,
							count: members.length,
							wireless: members.filter((c) => c.wireless).length,
							expanded: vOpen,
							label
						}
					});
					clientEdges.push({
						id: `cvedge-${vg}`,
						kind: "client",
						source: group,
						target: vg,
						parallel: 0
					});
					if (vOpen) hang(vg, members);
				}
			}
		}
		const stpParent = /* @__PURE__ */ new Map();
		for (const u of upstreams) if (u.confidence === "resolved" && u.upstreamDeviceId != null) stpParent.set(nodeId.device(u.deviceId), nodeId.device(u.upstreamDeviceId));
		else if (u.confidence === "external-upstream" && u.viaLinkId != null) {
			const far = farEnd.get(u.viaLinkId);
			if (far) stpParent.set(nodeId.device(u.deviceId), far);
		}
		const stpRoots = /* @__PURE__ */ new Set();
		const notes = /* @__PURE__ */ new Map();
		const pickRoot = (comp) => {
			const managed = comp.filter((id) => deviceIds.has(id));
			let root = null;
			let verdict = null;
			if (bridges.length && managed.length) {
				verdict = resolveStpRoot(managed, bridges);
				if (verdict.deviceId && managed.includes(verdict.deviceId)) {
					stpRoots.add(verdict.deviceId);
					root = verdict.deviceId;
				}
			}
			if (!root) {
				const inComp = new Set(comp);
				let bestScore = -1;
				for (const id of comp) {
					const score = (deviceIds.has(id) ? 1e3 : 0) + [...adj.get(id) || []].filter((x) => inComp.has(x)).length;
					if (score > bestScore) {
						root = id;
						bestScore = score;
					}
				}
			}
			const above = [...adj.get(root) || []].find((n) => UPSTREAM_KINDS.has(manualById.get(n)?.kind ?? ""));
			if (verdict?.confidence === "external" && root) {
				const named = input.stpDomains?.find((d) => d.rootBridgeId.toLowerCase() === (verdict.rootBridgeId ?? "").toLowerCase())?.guessedName;
				notes.set(root, `Spanning-tree root is outside the managed fleet${verdict.rootBridgeId ? ` (${verdict.rootBridgeId}${named ? `, probably ${named}` : ""})` : ""}`);
			}
			return above ?? root;
		};
		const visited = /* @__PURE__ */ new Set();
		const components = [];
		for (const id of adj.keys()) {
			if (visited.has(id)) continue;
			const stack = [id];
			const comp = [];
			while (stack.length) {
				const n = stack.pop();
				if (visited.has(n)) continue;
				visited.add(n);
				comp.push(n);
				for (const m of adj.get(n) || []) if (!visited.has(m)) stack.push(m);
			}
			components.push(comp);
		}
		components.sort((a, b) => b.length - a.length);
		const loose = components.filter((c) => c.length === 1).map((c) => c[0]);
		const deviceById = new Map(devices.map((d) => [nodeId.device(d.id), d]));
		const tierOf = (id) => deviceTier(deviceById.get(id)?.device_type);
		const degree = (id) => adj.get(id)?.size ?? 0;
		const rootBridges = /* @__PURE__ */ new Set();
		if (bridges.length) for (const comp of components) {
			const v = resolveStpRoot(comp.filter((id) => deviceIds.has(id)), bridges);
			if (v.deviceId) rootBridges.add(v.deviceId);
		}
		const before = (a, b) => tierOf(a) - tierOf(b) || Number(rootBridges.has(b)) - Number(rootBridges.has(a)) || degree(b) - degree(a) || String(deviceById.get(a)?.name ?? a).localeCompare(String(deviceById.get(b)?.name ?? b));
		const upParent = input.waysUp?.length ? wayUpParents(input.waysUp, farEnd, (id) => adj.has(id), before, (a, b) => adj.get(a)?.has(b) ?? false) : null;
		const parentOfNode = (id) => upParent?.get(id) ?? stpParent.get(id);
		const externalIds = new Set(externalNodes.map((e) => e.id));
		const isExternal = (id) => externalIds.has(id);
		const overrideKind = new Map(Object.entries(input.neighbourOverrides ?? {}).map(([id, o]) => [id, o.kind ?? void 0]));
		/** Routers on top of their part of the map, for the "Gateway" chip. */
		const gateways = /* @__PURE__ */ new Set();
		const trees = components.filter((c) => c.length > 1).map((comp, ci) => {
			const inComp = new Set(comp);
			const stpTop = pickRoot(comp);
			const compParent = new Map([...upParent ?? []].filter(([k, v]) => inComp.has(k) && inComp.has(v)));
			const edgeRank = (id) => EDGE_KINDS.indexOf(manualById.get(id)?.kind ?? overrideKind.get(id) ?? "");
			const edge = comp.filter((id) => edgeRank(id) >= 0).sort((a, b) => edgeRank(a) - edgeRank(b) || a.localeCompare(b))[0];
			const deviceTops = !edge && upParent ? pickTops(comp.filter((id) => deviceIds.has(id)), compParent, tierOf, before) : [];
			for (const t of deviceTops) if (tierOf(t) === 0) gateways.add(t);
			const tops = edge ? [edge] : deviceTops.map((t) => [...adj.get(t) || []].find((n) => UPSTREAM_KINDS.has(manualById.get(n)?.kind ?? "")) ?? t);
			const hops = /* @__PURE__ */ new Map();
			if (edge) {
				const q = [edge];
				hops.set(edge, 0);
				while (q.length) {
					const cur = q.shift();
					for (const n of adj.get(cur) || []) if (inComp.has(n) && !hops.has(n)) {
						hops.set(n, hops.get(cur) + 1);
						q.push(n);
					}
				}
			}
			const upOf = (id) => {
				const up = parentOfNode(id);
				if (!edge || !up || isExternal(up)) return up;
				return (hops.get(up) ?? 1e400) < (hops.get(id) ?? 1e400) ? up : void 0;
			};
			const root = tops.length > 1 ? `${VIRTUAL_TOP}${ci}` : tops[0] ?? stpTop;
			const children = /* @__PURE__ */ new Map([[root, tops.length > 1 ? [...tops] : []]]);
			const placed = /* @__PURE__ */ new Set([root, ...tops.length > 1 ? tops : []]);
			const queue = tops.length > 1 ? [...tops] : [root];
			for (const t of tops.length > 1 ? tops : []) children.set(t, []);
			while (queue.length) {
				const cur = queue.shift();
				for (const n of adj.get(cur) || []) {
					if (!inComp.has(n) || placed.has(n)) continue;
					const real = upOf(n);
					if (real && real !== cur && inComp.has(real) && !placed.has(real)) {
						if (!isExternal(real)) continue;
						placed.add(real);
						children.set(real, []);
						children.get(cur).push(real);
						queue.push(real);
						placed.add(n);
						children.set(n, []);
						children.get(real).push(n);
						queue.push(n);
						continue;
					}
					placed.add(n);
					children.set(n, []);
					children.get(cur).push(n);
					queue.push(n);
				}
			}
			let left = comp.filter((id) => !placed.has(id));
			while (left.length) {
				const count = left.length;
				for (const id of [...left]) {
					const at = [...adj.get(id) || []].find((n) => placed.has(n));
					if (!at) continue;
					placed.add(id);
					children.set(id, []);
					children.get(at).push(id);
					left = left.filter((x) => x !== id);
				}
				if (left.length === count) break;
			}
			return {
				rootId: root,
				children
			};
		});
		clientNodes.push(...hostChips);
		const clientIds = new Set(clientNodes.map((c) => c.id));
		const labelledChips = new Set(clientNodes.filter((c) => c.kind === "clientGroup" && c.data.label).map((c) => c.id));
		const tunnelPeers = /* @__PURE__ */ new Map();
		const parentOf = /* @__PURE__ */ new Map();
		if (upParent) {
			const handEnds = new Set(handLinks.flatMap((hl) => [endId(hl.a), endId(hl.b)]));
			for (const t of trees) for (const [p, kids] of t.children) for (const k of [...kids]) {
				if (!externalIds.has(k) || handEnds.has(k) || (t.children.get(k)?.length ?? 0) > 0) continue;
				const own = cables.filter((c) => c.source === k || c.target === k);
				if (!own.length || !own.every((c) => c.logical === "tunnel")) continue;
				tunnelPeers.set(k, p);
				kids.splice(kids.indexOf(k), 1);
				t.children.delete(k);
			}
		}
		const lr = input.direction === "right";
		const laid = layoutForest(trees, loose, lr ? LR_LAYOUT : void 0, void 0, (id) => id.startsWith(VIRTUAL_TOP) ? {
			w: 0,
			h: 0
		} : labelledChips.has(id) ? lr ? {
			w: .4,
			h: .75
		} : {
			w: 1,
			h: .5
		} : clientIds.has(id) ? lr ? {
			w: .45,
			h: .75
		} : {
			w: .75,
			h: .6
		} : {
			w: 1,
			h: 1
		});
		for (const [peer, beside] of tunnelPeers) {
			const at = laid.positions.get(beside);
			if (!at) continue;
			const free = (x) => ![...laid.positions.values()].some((q) => Math.abs(q.y - at.y) < .5 && Math.abs(q.x - x) < .95);
			const sides = at.x <= laid.widthSlots / 2 ? [-1, 1] : [1, -1];
			let placedAt = null;
			for (let step = 1; step <= 4 && !placedAt; step++) for (const dir of sides) if (free(at.x + dir * step * 1.1)) {
				placedAt = {
					x: at.x + dir * step * 1.1,
					y: at.y
				};
				break;
			}
			laid.positions.set(peer, placedAt ?? {
				x: at.x + 1.1,
				y: at.y + 1
			});
			parentOf.set(peer, beside);
		}
		const auto = (id) => {
			const p = laid.positions.get(id) ?? {
				x: 0,
				y: 0
			};
			return lr ? {
				x: p.y * 340,
				y: p.x * 150
			} : {
				x: p.x * 240,
				y: p.y * 150
			};
		};
		const saved = Object.fromEntries(Object.entries(input.saved ?? {}).filter(([id]) => !chipHosts.has(id)));
		for (const t of trees) for (const [p, kids] of t.children) for (const k of kids) parentOf.set(k, p);
		const placed = /* @__PURE__ */ new Map();
		const savedVals = Object.values(saved);
		const anySaved = savedVals.length > 0;
		const belowY = anySaved ? Math.max(...savedVals.map((v) => v.y)) + 225 : 0;
		const unsavedTop = (() => {
			const ys = [...adj.keys()].filter((id) => !saved[id]).map((id) => auto(id).y);
			return ys.length ? Math.min(...ys) : 0;
		})();
		const resolve = (id, depth = 0) => {
			const hit = placed.get(id);
			if (hit) return hit;
			let out;
			if (saved[id]) out = saved[id];
			else {
				const parent = parentOf.get(id);
				if (parent && depth < 64 && hasSavedAncestor(parent)) {
					const pp = resolve(parent, depth + 1);
					const a = auto(id);
					const ap = auto(parent);
					out = {
						x: pp.x + (a.x - ap.x),
						y: pp.y + (a.y - ap.y)
					};
				} else if (anySaved) {
					const a = auto(id);
					out = {
						x: a.x,
						y: belowY + (a.y - unsavedTop)
					};
				} else out = auto(id);
			}
			placed.set(id, out);
			return out;
		};
		function hasSavedAncestor(id) {
			let cur = id;
			for (let i = 0; cur && i < 64; i++) {
				if (saved[cur]) return true;
				cur = parentOf.get(cur);
			}
			return false;
		}
		const pos = (id) => resolve(id);
		const hasEdge = /* @__PURE__ */ new Set();
		const outNodes = [
			...devices.map((d) => {
				const id = nodeId.device(d.id);
				return {
					id,
					kind: "device",
					...pos(id),
					data: {
						...d,
						isRootBridge: stpRoots.has(id),
						stpNote: notes.get(id) ?? null,
						orphan: loose.includes(id),
						gateway: gateways.has(id)
					}
				};
			}),
			...externalNodes.map((e) => {
				const o = input.neighbourOverrides?.[e.id];
				return {
					id: e.id,
					kind: "external",
					...pos(e.id),
					data: {
						...e,
						...o?.name ? {
							name: o.name,
							discoveredName: e.name
						} : {},
						overrideKind: o?.kind ?? null,
						...chipHosts.has(e.id) ? { inChip: true } : {}
					}
				};
			}),
			...nodes.map((n) => {
				const id = nodeId.manual(n.id);
				return {
					id,
					kind: "manual",
					...pos(id),
					data: {
						...n,
						orphan: loose.includes(id)
					}
				};
			}),
			...clientNodes.map((c) => ({
				...c,
				...pos(c.id)
			}))
		].map((n) => {
			const parent = parentOf.get(n.id);
			const withParent = parent && !parent.startsWith(VIRTUAL_TOP) ? {
				...n,
				parent
			} : n;
			return saved[n.id] ? {
				...withParent,
				pinned: true
			} : withParent;
		});
		const edges = [];
		const pairCount = /* @__PURE__ */ new Map();
		const nextParallel = (a, b) => {
			const k = [a, b].sort().join("|");
			const n = pairCount.get(k) ?? 0;
			pairCount.set(k, n + 1);
			hasEdge.add(a);
			hasEdge.add(b);
			return n;
		};
		for (const cable of cables) edges.push({
			...cable,
			parallel: nextParallel(cable.source, cable.target)
		});
		for (const hl of handLinks) {
			const src = endId(hl.a);
			const dst = endId(hl.b);
			if (!adj.has(src) || !adj.has(dst)) continue;
			const label = [hl.aPort || hl.bPort ? `${hl.aPort ?? "?"} ↔ ${hl.bPort ?? "?"}` : "", hl.label].filter(Boolean).join(" · ") || void 0;
			edges.push({
				id: `hand-${hl.id}`,
				kind: "hand",
				source: src,
				target: dst,
				label,
				deleteId: hl.id,
				parallel: nextParallel(src, dst)
			});
		}
		for (const e of clientEdges) edges.push(e);
		for (const e of hostChipEdges) edges.push(e);
		return {
			nodes: outNodes,
			edges,
			orphanCount: devices.filter((d) => !hasEdge.has(nodeId.device(d.id)) && loose.includes(nodeId.device(d.id))).length
		};
	}
	/**
	* One edge per cable. Each end of a cable reports it (A sees B on ether5, B sees
	* A on sfp1), and a pair of switches can be joined by two cables, one of them
	* blocked by spanning tree. Two reports are the same cable when their ports
	* match up; the cable takes the more telling role of its two ends.
	*/
	function mergeCables(discovered, farEnd) {
		const cables = [];
		for (const l of discovered) {
			const dst = farEnd.get(l.id);
			if (!l.from_device_id || !dst) continue;
			const src = String(l.from_device_id);
			const fromPort = l.from_interface || void 0;
			const toPort = l.to_interface || void 0;
			const fromType = l.from_interface_type || void 0;
			const fromBond = l.from_interface_bond || void 0;
			const same = cables.find((c) => {
				if (c.a === src && c.b === dst) return !fromPort || !c.aPort || c.aPort === fromPort;
				if (c.a === dst && c.b === src) {
					if ((c.protocol === "lldp" && l.link_type === "cdp" || c.protocol === "cdp" && l.link_type === "lldp") && !(fromPort?.trim() && toPort?.trim() && c.aPort?.trim() && c.bPort?.trim())) return false;
					return (!fromPort || !c.bPort || c.bPort === fromPort) && (!toPort || !c.aPort || c.aPort === toPort);
				}
				return false;
			});
			if (same) {
				if (same.a === src) {
					same.aPort ??= fromPort;
					same.bPort ??= toPort;
					same.aType ??= fromType;
					same.aBond ??= fromBond;
				} else {
					same.bPort ??= fromPort;
					same.aPort ??= toPort;
					same.bType ??= fromType;
					same.bBond ??= fromBond;
				}
				if (l.stp_role) same.roles.push(l.stp_role);
				if (l.link_type === "ospf" && l.link_state === "down") same.down = true;
			} else cables.push({
				a: src,
				b: dst,
				aPort: fromPort,
				bPort: toPort,
				aType: fromType,
				aBond: fromBond,
				roles: l.stp_role ? [l.stp_role] : [],
				protocol: l.link_type,
				...l.link_type === "ospf" ? {
					ospf: true,
					down: l.link_state === "down"
				} : {}
			});
		}
		const used = /* @__PURE__ */ new Map();
		return cables.map((c) => {
			const role = c.roles.some((r) => r === "alternate" || r === "backup") ? "blocked" : c.roles.includes("root") ? "root" : c.roles.includes("designated") ? "designated" : void 0;
			const ports = c.aPort && c.bPort ? `${c.aPort} ↔ ${c.bPort}` : c.aPort ?? c.bPort ?? "";
			const base = `cable:${[`${c.a}@${c.aPort ?? ""}`, `${c.b}@${c.bPort ?? ""}`].sort().join("|")}`.replace(/[^A-Za-z0-9:_.|@-]/g, "_");
			const n = used.get(base) ?? 0;
			used.set(base, n + 1);
			const id = n ? `${base}.${n}` : base;
			const kind = linkKind(portKind(c.aPort, c.aType), portKind(c.bPort, c.bType));
			return {
				id,
				kind: "discovered",
				source: c.a,
				target: c.b,
				label: ports || void 0,
				role,
				...kind !== "physical" ? { logical: kind } : {},
				...c.ospf ? {
					ospf: true,
					...c.down ? { down: true } : {}
				} : {},
				...c.aBond || c.bBond ? { bonds: c.aPort && c.bPort ? [c.aBond, c.bBond] : [c.aPort ? c.aBond : c.bBond, void 0] } : {}
			};
		});
	}
	/**
	* One line per pair of cards for what isn't a cable (#367). Two routers heard
	* over CDP on vlan10...vlan98 and vrrp10...vrrp98 beside the cable between
	* them drew 16 lines. Sightings on logical ports and tunnels fold into the
	* pair's first cable, which lists them; with no cable, into the first of
	* them. Every cable stays: two cables between two switches are two lines.
	*/
	function foldLogical(cables) {
		const pairOf = (c) => [c.source, c.target].sort().join("|");
		const keeper = /* @__PURE__ */ new Map();
		for (const c of cables) {
			const k = pairOf(c);
			const cur = keeper.get(k);
			if (!cur || cur.logical && !c.logical) keeper.set(k, c);
		}
		const out = [];
		const into = /* @__PURE__ */ new Map();
		for (const c of cables) if (c === keeper.get(pairOf(c)) || !c.logical) {
			const copy = { ...c };
			into.set(c, copy);
			out.push(copy);
		}
		for (const c of cables) {
			const keep = keeper.get(pairOf(c));
			if (c === keep || !c.logical) continue;
			const target = into.get(keep);
			target.folded = [...target.folded ?? [], c.label ?? "port not known"];
		}
		return out;
	}
	return {
		buildTopologyGraph,
		SLOT_W: 240,
		ROW_H: 150
	};
})();
if (typeof module !== "undefined") module.exports = webTopology;
