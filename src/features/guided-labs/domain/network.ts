import { canonicalPortName } from '../../../utils/ipv4';
import type { NetworkCable, NetworkDevice, NetworkPort } from '../../../types/NetworkTypes';
import { isRecord } from '../../../utils/guards';
import { networkOf, parseIpv4 } from '../../../utils/ipv4';
import { createIpReachability, type IpReachability, type OspfRoute } from './l3';
import { carriesVlan, portLineUp, untaggedVlanOf, vlanAfterHop } from '../../../utils/linkState';
import { ping6, type Ipv6PingResult, type Ipv6Topology } from '../../ipv6/domain/forwarding';

/**
 * Derives protocol state (spanning tree, VLAN reachability, OSPF adjacencies and
 * routes) from the configuration held in the store. The simulator keeps the
 * configuration; it does not run the protocols, so the lab checker computes what
 * a real network would converge to. Pure: no store, clock or randomness.
 */

export type StpRole = 'root' | 'designated' | 'alternate' | 'backup';
export interface PortStp {
  role: StpRole;
  blocked: boolean;
}

export interface NetworkView {
  deviceByName: (name: string) => NetworkDevice | undefined;
  portByName: (device: NetworkDevice, name: string) => NetworkPort | undefined;
  /** Host names of the elected root bridges (one per connected group of STP switches). */
  stpRoots: readonly string[];
  /** Host name of the root of this switch's own spanning tree. */
  stpRootOf: (device: NetworkDevice) => string | undefined;
  /** Cost of the path from this switch to its root, in the Cisco port costs. */
  stpPathCost: (device: NetworkDevice) => number;
  stpPort: (device: NetworkDevice, port: NetworkPort) => PortStp | undefined;
  /** "<device>:<port>" of every port blocked by spanning tree. */
  blockedPorts: readonly string[];
  l2Reachable: (a: NetworkDevice, b: NetworkDevice) => boolean;
  /** Whether frames of `vlan` from `from` can arrive at `port` of `to`. */
  vlanReaches: (from: NetworkDevice, to: NetworkDevice, port: NetworkPort, vlan: number) => boolean;
  /** With an area, the neighbours must share a link in that area (compared as numbers). */
  ospfAdjacent: (a: NetworkDevice, b: NetworkDevice, area?: string) => boolean;
  /** Prefixes ("198.51.100.0/24") a router learns from other routers, not its own. */
  ospfLearned: (device: NetworkDevice) => ReadonlySet<string>;
  /** The OSPF area a router advertises a connected network in ("192.0.2.0/24"), or undefined when it does not. */
  ospfNetworkArea: (device: NetworkDevice, cidr: string) => string | undefined;
  /** A ping from the device to the address succeeds, request and reply, honouring routes and access lists. */
  ipReachable: IpReachability;
  /** The routes a device uses: one per destination, usable routes only (chosen in l3.ts). */
  activeRoutes: IpReachability['activeRoutes'];
  /** What `show ip route` lists: connected, active stored and OSPF learned routes. */
  routingTable: IpReachability['routingTable'];
  /** The networks of the interfaces that are up and have an address. */
  connectedRoutes: IpReachability['connectedRoutes'];
  /** Whether a physical port carries traffic: cabled and not shut down at either end. */
  linkUp: (port: NetworkPort) => boolean;
  /** Devices and shared links as IPv6 forwarding sees them: the same layer 2 as IPv4. */
  ipv6Topology: Ipv6Topology;
  /** An IPv6 ping from the device to the address, request and reply, over IPv6 routes. */
  ipv6Ping: (from: NetworkDevice, address: string) => Ipv6PingResult & { reason: string };
  /** Number of links of an Eth-Trunk on `device` that are bundled with a compatible Eth-Trunk on `peer`. */
  trunkLinks: (device: NetworkDevice, trunkId: string, peer: NetworkDevice) => number;
}

const DEFAULT_STP_PRIORITY = 32768;
const DEFAULT_HELLO = 10;
const DEFAULT_DEAD = 40;

export { canonicalPortName };

const nativeVlan = (port: NetworkPort): number => untaggedVlanOf(port);
const isSwitch = (device: NetworkDevice): boolean => device.type === 'Switch';


/** A tagged subinterface accepts a VLAN only when the switch port sends that VLAN with a tag. */
function sendsTagged(port: NetworkPort, vlan: number): boolean {
  if (port.config.mode !== 'trunk' && port.config.mode !== 'hybrid') return false;
  if (nativeVlan(port) === vlan) return false;
  return (port.config.allowedVlans ?? []).includes(vlan);
}

interface Link {
  x: NetworkDevice;
  px: NetworkPort;
  y: NetworkDevice;
  py: NetworkPort;
}

export function buildNetworkView(devices: readonly NetworkDevice[], cables: readonly NetworkCable[]): NetworkView {
  const byId = new Map(devices.map((d) => [d.id, d]));
  const byName = new Map(devices.map((d) => [d.hostname, d]));

  const links: Link[] = [];
  const farEnd = new Map<NetworkPort, NetworkPort>();
  const peerOf = new Map<string, { device: NetworkDevice; port: NetworkPort }>();
  for (const cable of cables) {
    const x = byId.get(cable.sourceDeviceId);
    const y = byId.get(cable.targetDeviceId);
    const px = x?.ports.find((p) => p.id === cable.sourcePortId);
    const py = y?.ports.find((p) => p.id === cable.targetPortId);
    if (!x || !y || !px || !py) continue;
    links.push({ x, px, y, py });
    farEnd.set(px, py);
    farEnd.set(py, px);
    peerOf.set(`${x.id}/${px.id}`, { device: y, port: py });
    peerOf.set(`${y.id}/${py.id}`, { device: x, port: px });
  }
  const key = (d: NetworkDevice, p: NetworkPort): string => `${d.id}/${p.id}`;
  const isUp = (port: NetworkPort): boolean => portLineUp(port, farEnd.get(port));

  // ---- Spanning tree -------------------------------------------------------
  const stpSwitches = devices.filter((d) => isSwitch(d) && d.stpEnabled === true);
  const stpIds = new Set(stpSwitches.map((d) => d.id));
  const rawStpLinks = links.filter((l) => stpIds.has(l.x.id) && stpIds.has(l.y.id) && isUp(l.px) && isUp(l.py));
  const trunkOf = (device: NetworkDevice, port: NetworkPort) => {
    const id = port.ethTrunkId ?? port.config.ethTrunkId;
    if (!id) return undefined;
    return (device.ethTrunks ?? []).find((trunk) => trunk.id === id && trunk.members.includes(port.id) && trunk.enabled !== false);
  };
  const trunkModesCompatible = (a: string, b: string): boolean => {
    if (a === 'static' || b === 'static') return a === b;
    return a === 'active' || b === 'active';
  };
  const bundleKey = (link: Link): string | null => {
    const mine = trunkOf(link.x, link.px);
    const theirs = trunkOf(link.y, link.py);
    if (!mine || !theirs || !trunkModesCompatible(mine.mode, theirs.mode)) return null;
    const left = `${link.x.id}/${mine.id}`;
    const right = `${link.y.id}/${theirs.id}`;
    return left < right ? `${left}|${right}` : `${right}|${left}`;
  };
  const portNumber = (device: NetworkDevice, port: NetworkPort): number => {
    const index = device.ports.findIndex((item) => item.id === port.id);
    return index >= 0 ? index + 1 : Number.MAX_SAFE_INTEGER;
  };
  const bundleMembers = new Map<string, Link[]>();
  for (const link of rawStpLinks) {
    const keyOfBundle = bundleKey(link);
    if (!keyOfBundle) continue;
    const members = bundleMembers.get(keyOfBundle) ?? [];
    members.push(link);
    bundleMembers.set(keyOfBundle, members);
  }
  const formedBundleOf = new Map<string, NetworkPort[]>();
  const bundled = new Set<Link>();
  const stpLinks: Link[] = [];
  const memberScore = (link: Link): [number, number] => {
    const a = portNumber(link.x, link.px);
    const b = portNumber(link.y, link.py);
    return a < b ? [a, b] : [b, a];
  };
  for (const members of bundleMembers.values()) {
    if (members.length < 2) continue;
    const ordered = [...members].sort((left, right) => {
      const [la, lb] = memberScore(left);
      const [ra, rb] = memberScore(right);
      return la - ra || lb - rb;
    });
    stpLinks.push(ordered[0]);
    const portsOf = new Map<string, NetworkPort[]>();
    for (const link of members) {
      bundled.add(link);
      const left = portsOf.get(link.x.id) ?? [];
      left.push(link.px);
      portsOf.set(link.x.id, left);
      const right = portsOf.get(link.y.id) ?? [];
      right.push(link.py);
      portsOf.set(link.y.id, right);
    }
    for (const link of members) {
      formedBundleOf.set(key(link.x, link.px), portsOf.get(link.x.id) ?? [link.px]);
      formedBundleOf.set(key(link.y, link.py), portsOf.get(link.y.id) ?? [link.py]);
    }
  }
  for (const link of rawStpLinks) {
    if (!bundled.has(link)) stpLinks.push(link);
  }
  const memberPorts = (device: NetworkDevice, port: NetworkPort): NetworkPort[] =>
    formedBundleOf.get(key(device, port)) ?? [port];
  const bridgeCompare = (a: NetworkDevice, b: NetworkDevice): number => {
    const pa = a.stpPriority ?? DEFAULT_STP_PRIORITY;
    const pb = b.stpPriority ?? DEFAULT_STP_PRIORITY;
    if (pa !== pb) return pa - pb;
    const ma = a.macAddress ?? '';
    const mb = b.macAddress ?? '';
    return ma < mb ? -1 : ma > mb ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  };
  const linkCost = (p: NetworkPort): number => ((p.speed ?? 1000) >= 10000 ? 2000 : 20000);

  const stpPorts = new Map<string, PortStp>();
  const roots: string[] = [];
  const rootOf = new Map<string, NetworkDevice>();
  const rootPortOf = new Map<string, NetworkPort>();
  const seen = new Set<string>();
  for (const start of stpSwitches) {
    if (seen.has(start.id)) continue;
    // Connected group of switches.
    const group: NetworkDevice[] = [];
    const queue = [start];
    seen.add(start.id);
    while (queue.length > 0) {
      const current = queue.shift() as NetworkDevice;
      group.push(current);
      for (const l of stpLinks) {
        const other = l.x.id === current.id ? l.y : l.y.id === current.id ? l.x : null;
        if (other && !seen.has(other.id)) {
          seen.add(other.id);
          queue.push(other);
        }
      }
    }
    const root = group.reduce((best, d) => (bridgeCompare(d, best) < 0 ? d : best), group[0]);
    roots.push(root.hostname);
    for (const d of group) rootOf.set(d.id, root);
    const dist = new Map<string, number>(group.map((d) => [d.id, d.id === root.id ? 0 : Infinity]));
    for (let round = 0; round < group.length; round += 1) {
      for (const l of stpLinks) {
        if (!dist.has(l.x.id) || !dist.has(l.y.id)) continue;
        const dx = dist.get(l.x.id) as number;
        const dy = dist.get(l.y.id) as number;
        if (dx + linkCost(l.px) < dy) dist.set(l.y.id, dx + linkCost(l.px));
        if (dy + linkCost(l.py) < dx) dist.set(l.x.id, dy + linkCost(l.py));
      }
    }
    // Root port of every non-root switch: cheapest path, then lowest neighbour bridge,
    // then the neighbour port number, then the local port number.
    const rootPort = new Map<string, NetworkPort>();
    for (const d of group) {
      if (d.id === root.id) continue;
      let best: { total: number; neighbour: NetworkDevice; port: NetworkPort; neighbourPort: NetworkPort } | null = null;
      for (const l of stpLinks) {
        const mine =
          l.x.id === d.id ? { p: l.px, n: l.y, np: l.py } : l.y.id === d.id ? { p: l.py, n: l.x, np: l.px } : null;
        if (!mine || !dist.has(mine.n.id)) continue;
        const total = (dist.get(mine.n.id) as number) + linkCost(mine.p);
        const better =
          best === null ||
          total < best.total ||
          (total === best.total &&
            (bridgeCompare(mine.n, best.neighbour) < 0 ||
              (bridgeCompare(mine.n, best.neighbour) === 0 &&
                (portNumber(mine.n, mine.np) < portNumber(best.neighbour, best.neighbourPort) ||
                  (portNumber(mine.n, mine.np) === portNumber(best.neighbour, best.neighbourPort) &&
                    portNumber(d, mine.p) < portNumber(d, best.port))))));
        if (better) best = { total, neighbour: mine.n, port: mine.p, neighbourPort: mine.np };
      }
      if (best) {
        rootPort.set(d.id, best.port);
        rootPortOf.set(d.id, best.port);
      }
    }
    const groupIds = new Set(group.map((d) => d.id));
    for (const l of stpLinks) {
      if (!groupIds.has(l.x.id)) continue;
      const rx = [dist.get(l.x.id) as number, l.x, l.px] as const;
      const ry = [dist.get(l.y.id) as number, l.y, l.py] as const;
      const sameSwitch = l.x.id === l.y.id;
      const xWins = sameSwitch
        ? portNumber(l.x, l.px) <= portNumber(l.y, l.py)
        : rx[0] !== ry[0]
          ? rx[0] < ry[0]
          : bridgeCompare(l.x, l.y) !== 0
            ? bridgeCompare(l.x, l.y) < 0
            : portNumber(l.x, l.px) <= portNumber(l.y, l.py);
      const [win, lose] = xWins ? [rx, ry] : [ry, rx];
      const chosen = rootPort.get(lose[1].id);
      const isRoot =
        chosen !== undefined &&
        (chosen.id === lose[2].id || memberPorts(lose[1], chosen).some((port) => port.id === lose[2].id));
      const winRole = { role: 'designated' as const, blocked: false };
      const loseRole = isRoot
        ? { role: 'root' as const, blocked: false }
        : sameSwitch
          ? { role: 'backup' as const, blocked: true }
          : { role: 'alternate' as const, blocked: true };
      for (const port of memberPorts(win[1], win[2])) stpPorts.set(key(win[1], port), winRole);
      for (const port of memberPorts(lose[1], lose[2])) stpPorts.set(key(lose[1], port), loseRole);
    }
  }
  const blockedPorts: string[] = [];
  for (const d of stpSwitches) {
    for (const p of d.ports) {
      if (stpPorts.get(key(d, p))?.blocked === true) blockedPorts.push(`${d.hostname}:${p.name}`);
    }
  }
  const isBlocked = (d: NetworkDevice, p: NetworkPort): boolean => stpPorts.get(key(d, p))?.blocked === true;
  const ciscoCost = (port: NetworkPort): number => {
    const speed = port.speed ?? 1000;
    if (speed >= 10000) return 2;
    if (speed >= 1000) return 4;
    if (speed >= 100) return 19;
    return 100;
  };
  const pathCostOf = new Map<string, number>();
  for (const device of stpSwitches) {
    const root = rootOf.get(device.id);
    if (!root || root.id === device.id) {
      pathCostOf.set(device.id, 0);
      continue;
    }
    let cost = 0;
    let current = device;
    const walked = new Set<string>();
    while (current.id !== root.id && !walked.has(current.id)) {
      walked.add(current.id);
      const port = rootPortOf.get(current.id);
      if (!port) break;
      cost += ciscoCost(port);
      const peer = peerOf.get(key(current, port));
      if (!peer) break;
      current = peer.device;
    }
    pathCostOf.set(device.id, cost);
  }

  const vlanReaches = (from: NetworkDevice, to: NetworkDevice, port: NetworkPort, vlan: number): boolean => {
    if (!isUp(port)) return false;
    for (const hostPort of from.ports) {
      const peer = peerOf.get(key(from, hostPort));
      if (!peer || !isUp(hostPort) || !isUp(peer.port)) continue;
      if (peer.device.id === to.id && peer.port.id === port.id) continue;
      if (!isSwitch(peer.device) || peer.port.config.mode !== 'access' || isBlocked(peer.device, peer.port)) continue;
      if (nativeVlan(peer.port) !== vlan) continue;
      const visited = new Set<string>();
      const queue: NetworkDevice[] = [peer.device];
      visited.add(peer.device.id);
      while (queue.length > 0) {
        const sw = queue.shift() as NetworkDevice;
        for (const swPort of sw.ports) {
          if (!carriesVlan(sw, swPort, vlan, isUp) || isBlocked(sw, swPort)) continue;
          const far = peerOf.get(key(sw, swPort));
          if (!far || !isUp(far.port)) continue;
          if (far.device.id === to.id && far.port.id === port.id) return sendsTagged(swPort, vlan);
          const arrived = vlanAfterHop(swPort, far.port, vlan);
          if (arrived === vlan && isSwitch(far.device) && carriesVlan(far.device, far.port, arrived, isUp) && !isBlocked(far.device, far.port) && !visited.has(far.device.id)) {
            visited.add(far.device.id);
            queue.push(far.device);
          }
        }
      }
    }
    return false;
  };

  // ---- VLAN reachability ---------------------------------------------------
  const l2Reachable = (a: NetworkDevice, b: NetworkDevice): boolean => {
    if (a.id === b.id) return true;
    const visited = new Set<string>();
    const queue: Array<{ sw: NetworkDevice; vlan: number }> = [];
    const enter = (sw: NetworkDevice, vlan: number): void => {
      const id = `${sw.id}/${vlan}`;
      if (visited.has(id)) return;
      visited.add(id);
      queue.push({ sw, vlan });
    };
    for (const port of a.ports) {
      const peer = peerOf.get(key(a, port));
      if (!peer || !isUp(port) || !isUp(peer.port)) continue;
      if (peer.device.id === b.id) return true;
      if (isSwitch(peer.device) && peer.port.config.mode === 'access' && !isBlocked(peer.device, peer.port)) {
        if (carriesVlan(peer.device, peer.port, nativeVlan(peer.port), isUp)) enter(peer.device, nativeVlan(peer.port));
      }
    }
    while (queue.length > 0) {
      const { sw, vlan } = queue.shift() as { sw: NetworkDevice; vlan: number };
      for (const port of sw.ports) {
        if (!carriesVlan(sw, port, vlan, isUp) || isBlocked(sw, port)) continue;
        const peer = peerOf.get(key(sw, port));
        if (!peer || !isUp(peer.port)) continue;
        if (isSwitch(peer.device)) {
          const arrived = vlanAfterHop(port, peer.port, vlan);
          if (carriesVlan(peer.device, peer.port, arrived, isUp) && !isBlocked(peer.device, peer.port)) enter(peer.device, arrived);
        } else if (peer.device.id === b.id && port.config.mode === 'access') {
          return true;
        }
      }
    }
    return false;
  };

  // ---- OSPF ----------------------------------------------------------------
  interface Statement {
    network: number;
    wildcard: number;
    area: string;
  }
  const statementsOf = (d: NetworkDevice): Statement[] => {
    const out: Statement[] = [];
    for (const entry of d.ospfLsdb ?? []) {
      if (!isRecord(entry) || entry.type !== 'network' || typeof entry.network !== 'string') continue;
      const network = parseIpv4(entry.network);
      if (network === null) continue;
      let wildcard: number | null = null;
      if (typeof entry.wildcard === 'string') wildcard = parseIpv4(entry.wildcard);
      else if (typeof entry.mask === 'number' && entry.mask >= 0 && entry.mask <= 32) {
        wildcard = entry.mask === 32 ? 0 : 2 ** (32 - entry.mask) - 1;
      }
      const area = typeof entry.area === 'string' || typeof entry.area === 'number' ? String(entry.area) : null;
      if (wildcard !== null && area !== null) out.push({ network, wildcard, area });
    }
    return out;
  };
  interface Participating {
    port: NetworkPort;
    area: string;
    prefix: string;
    cidr: string;
  }
  const participating = (d: NetworkDevice): Participating[] => {
    if (d.ospfEnabled !== true) return [];
    const statements = statementsOf(d);
    const out: Participating[] = [];
    for (const port of d.ports) {
      const ip = port.config.ipAddress;
      const len = port.config.subnetMask;
      if (!ip || typeof len !== 'number' || !isUp(port)) continue;
      const addr = parseIpv4(ip);
      const net = networkOf(ip, len);
      if (addr === null || net === null) continue;
      const hit = statements.find((s) => (((addr ^ s.network) & ~s.wildcard) >>> 0) === 0);
      if (hit) out.push({ port, area: hit.area, prefix: net, cidr: `${net}/${len}` });
    }
    return out;
  };
  const routers = devices.filter((d) => d.type === 'Router');
  const partsOf = new Map(routers.map((d) => [d.id, participating(d)]));
  const timer = (d: NetworkDevice, field: 'hello' | 'dead', fallback: number): number => {
    const t: unknown = d.ospfTimers;
    return isRecord(t) && typeof t[field] === 'number' ? t[field] : fallback;
  };
  const adjacency = new Map<string, Set<string>>(routers.map((d) => [d.id, new Set<string>()]));
  const adjacentLinks: Array<Link & { area: string }> = [];
  const adjacencyAreas: Array<[string, string, string]> = [];
  for (const l of links) {
    const pa = partsOf.get(l.x.id)?.find((p) => p.port.id === l.px.id);
    const pb = partsOf.get(l.y.id)?.find((p) => p.port.id === l.py.id);
    if (!pa || !pb || pa.cidr !== pb.cidr || pa.area !== pb.area) continue;
    if (!l.x.routerId || !l.y.routerId || l.x.routerId === l.y.routerId) continue;
    if (timer(l.x, 'hello', DEFAULT_HELLO) !== timer(l.y, 'hello', DEFAULT_HELLO)) continue;
    if (timer(l.x, 'dead', DEFAULT_DEAD) !== timer(l.y, 'dead', DEFAULT_DEAD)) continue;
    adjacency.get(l.x.id)?.add(l.y.id);
    adjacency.get(l.y.id)?.add(l.x.id);
    adjacentLinks.push({ ...l, area: pa.area });
    adjacencyAreas.push([l.x.id, l.y.id, pa.area]);
  }
  // Routes by router and area: prefix -> hops and the neighbour address to send to.
  // Routers in one area share what they know; a router with an interface in area 0
  // (an area border router) passes routes between area 0 and its other areas. Areas
  // that do not touch area 0 never exchange routes.
  interface AreaRoute {
    hops: number;
    nextHop: string | null;
  }
  const tables = new Map<string, Map<string, Map<string, AreaRoute>>>();
  for (const d of routers) {
    const byArea = new Map<string, Map<string, AreaRoute>>();
    for (const p of partsOf.get(d.id) ?? []) {
      const table = byArea.get(p.area) ?? new Map<string, AreaRoute>();
      table.set(p.cidr, { hops: 0, nextHop: null });
      byArea.set(p.area, table);
    }
    tables.set(d.id, byArea);
  }
  const offer = (into: Map<string, AreaRoute>, cidr: string, hops: number, nextHop: string | null): boolean => {
    const known = into.get(cidr);
    if (known !== undefined && known.hops <= hops) return false;
    into.set(cidr, { hops, nextHop });
    return true;
  };
  const areaTable = (d: NetworkDevice, area: string): Map<string, AreaRoute> => {
    const byArea = tables.get(d.id) as Map<string, Map<string, AreaRoute>>;
    const table = byArea.get(area) ?? new Map<string, AreaRoute>();
    byArea.set(area, table);
    return table;
  };
  for (let round = 0; round <= routers.length * 2 + 2; round += 1) {
    let changed = false;
    for (const l of adjacentLinks) {
      const pairs: Array<[NetworkDevice, NetworkDevice, NetworkPort]> = [
        [l.x, l.y, l.py],
        [l.y, l.x, l.px],
      ];
      for (const [receiver, sender, senderPort] of pairs) {
        const address = senderPort.config.ipAddress ?? null;
        for (const [cidr, route] of [...areaTable(sender, l.area)]) {
          if (offer(areaTable(receiver, l.area), cidr, route.hops + 1, address)) changed = true;
        }
      }
    }
    for (const d of routers) {
      const byArea = tables.get(d.id) as Map<string, Map<string, AreaRoute>>;
      if (!byArea.has('0')) continue;
      for (const area of [...byArea.keys()]) {
        if (area === '0') continue;
        for (const [cidr, route] of [...areaTable(d, '0')]) {
          if (offer(areaTable(d, area), cidr, route.hops, route.nextHop)) changed = true;
        }
        for (const [cidr, route] of [...areaTable(d, area)]) {
          if (offer(areaTable(d, '0'), cidr, route.hops, route.nextHop)) changed = true;
        }
      }
    }
    if (!changed) break;
  }
  const ospfRoutes = (d: NetworkDevice): OspfRoute[] => {
    const own = new Set((partsOf.get(d.id) ?? []).map((p) => p.cidr));
    const best = new Map<string, { hops: number; nextHop: string }>();
    for (const table of tables.get(d.id)?.values() ?? []) {
      for (const [cidr, route] of table) {
        if (route.nextHop === null || own.has(cidr)) continue;
        const known = best.get(cidr);
        if (known === undefined || route.hops < known.hops) best.set(cidr, { hops: route.hops, nextHop: route.nextHop });
      }
    }
    const out: OspfRoute[] = [];
    for (const [cidr, route] of best) {
      const [net, length] = cidr.split('/');
      out.push({ net, prefix: Number(length), nextHop: route.nextHop, cost: route.hops + 1 });
    }
    return out;
  };
  const ospfLearned = (d: NetworkDevice): ReadonlySet<string> =>
    new Set(ospfRoutes(d).map((r) => `${r.net}/${r.prefix}`));

  // ---- Link aggregation ----------------------------------------------------
  const modesCompatible = (a: string, b: string): boolean => {
    if (a === 'static' || b === 'static') return a === b;
    return a === 'active' || b === 'active';
  };
  const trunkLinks = (device: NetworkDevice, trunkId: string, peer: NetworkDevice): number => {
    const mine = (device.ethTrunks ?? []).find((t) => t.id === trunkId);
    if (!mine) return 0;
    const counts = new Map<string, number>();
    for (const memberId of mine.members) {
      const port = device.ports.find((p) => p.id === memberId);
      const other = peerOf.get(`${device.id}/${memberId}`);
      if (!port || !other || other.device.id !== peer.id || !isUp(port) || !isUp(other.port)) continue;
      const theirs = (peer.ethTrunks ?? []).find(
        (t) => t.id === other.port.ethTrunkId && t.members.includes(other.port.id),
      );
      if (!theirs || !modesCompatible(mine.mode, theirs.mode)) continue;
      counts.set(theirs.id, (counts.get(theirs.id) ?? 0) + 1);
    }
    return Math.max(0, ...counts.values());
  };

  const reachability = createIpReachability({ devices, cables, peerOf, l2Reachable, isUp, ospfRoutes, vlanReaches, portBlocked: isBlocked });
  const ipv6Topology: Ipv6Topology = {
    devices: [...devices],
    linked: (a, b) => {
      const x = byId.get(a);
      const y = byId.get(b);
      return x !== undefined && y !== undefined && a !== b && l2Reachable(x, y);
    },
  };
  return {
    ipReachable: reachability,
    activeRoutes: reachability.activeRoutes,
    routingTable: reachability.routingTable,
    connectedRoutes: reachability.connectedRoutes,
    linkUp: isUp,
    ipv6Topology,
    ipv6Ping: (from, address) => {
      const result = ping6(ipv6Topology, from.id, address);
      const reason = result.output.find((line) => line.includes('time out')) ?? result.output[0] ?? '';
      return { ...result, reason: reason.trim() };
    },
    trunkLinks,
    deviceByName: (name) => byName.get(name),
    portByName: (device, name) => {
      const wanted = canonicalPortName(name);
      return device.ports.find((p) => canonicalPortName(p.name) === wanted);
    },
    stpRoots: roots,
    stpRootOf: (d) => rootOf.get(d.id)?.hostname,
    stpPathCost: (d) => pathCostOf.get(d.id) ?? 0,
    stpPort: (d, p) => stpPorts.get(key(d, p)),
    blockedPorts,
    l2Reachable,
    vlanReaches,
    ospfAdjacent: (a, b, area) => {
      if (area === undefined) return adjacency.get(a.id)?.has(b.id) === true;
      return adjacencyAreas.some(
        ([x, y, found]) => ((x === a.id && y === b.id) || (x === b.id && y === a.id)) && Number(found) === Number(area),
      );
    },
    ospfLearned,
    ospfNetworkArea: (d, cidr) => (partsOf.get(d.id) ?? []).find((p) => p.cidr === cidr)?.area,
  };
}
