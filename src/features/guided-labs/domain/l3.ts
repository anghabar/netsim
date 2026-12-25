import type { NetworkCable, NetworkDevice, NetworkPort, RouteEntry, Subinterface } from '../../../types/NetworkTypes';
import { isVrrpGroupMaster } from '../../../utils/vrrpMaster';
import { aclDecision } from '../../../store/slices/cli/helpers';
import { isRecord } from '../../../utils/guards';
import { nativeVlanOf, vlanInterfaceUp } from '../../../utils/linkState';
import { networkOf, parseIpv4 } from '../../../utils/ipv4';
import {
  compareRoutes,
  CONNECTED_PREFERENCE,
  ospfPreference,
  routePreference,
  VRP_STATIC_PREFERENCE,
} from '../../../utils/routing/preference';
import { translateInbound, translateOutbound } from '../../nat/domain/natEngine';
import type { IpNatState } from '../../nat/domain/natModel';
import { vlanAfterHop } from '../../../utils/linkState';

/** NAT state of each router during one reachability check, keyed by device id. */
type NatRun = Map<string, IpNatState>;

/** The NAT state a router has during a check: changed by this check, else as saved. */
const natOf = (run: NatRun, device: NetworkDevice): IpNatState | undefined =>
  run.get(device.id) ?? device.ipNat;

/**
 * IPv4 reachability derived from interface addresses, VLAN interfaces, static
 * routes, default gateways and access lists. A packet is followed hop by hop.
 *
 * This file is the one place that chooses a route. The choice is the same for
 * the lab checks, ping, traceroute and the routing table: a route is usable
 * only when its exit interface is up and its next hop is a neighbour on that
 * interface; among usable routes the longest prefix wins, then the lowest
 * preference, then the lowest metric. Equal routes keep their order.
 * Pure: it reads the topology it is given and nothing else.
 */

export interface L3Context {
  devices: readonly NetworkDevice[];
  cables: readonly NetworkCable[];
  peerOf: ReadonlyMap<string, { device: NetworkDevice; port: NetworkPort }>;
  l2Reachable: (a: NetworkDevice, b: NetworkDevice) => boolean;
  isUp: (port: NetworkPort) => boolean;
  vlanReaches: (from: NetworkDevice, to: NetworkDevice, port: NetworkPort, vlan: number) => boolean;
  /** Ports that spanning tree has blocked. Absent when the caller has no spanning-tree view. */
  portBlocked?: (device: NetworkDevice, port: NetworkPort) => boolean;
  /** Routes the router learned through OSPF, with the neighbour address to send to. */
  ospfRoutes?: (device: NetworkDevice) => OspfRoute[];
}

export interface OspfRoute {
  net: string;
  prefix: number;
  nextHop: string;
  /** Number of links to the network, each with cost 1. */
  cost?: number;
}

/** A transport flow the access lists can match on. */
interface Flow {
  protocol?: string;
  srcPort?: number;
  dstPort?: number;
}

const CLIENT_PORT = 49152;

interface Iface {
  device: NetworkDevice;
  ip: string;
  prefix: number;
  net: string;
  port?: NetworkPort;
  vlan?: number;
  subif?: Subinterface;
}

const MAX_HOPS = 16;

/** A default gateway on a host has the preference of a VRP static route. */
const GATEWAY_PREFERENCE = VRP_STATIC_PREFERENCE;

const inside = (ip: string, net: string, prefix: number): boolean => {
  const mine = networkOf(ip, prefix);
  return mine !== null && mine === net;
};

/** Given by the console commands: the packet leaves from the interface that faces the destination. */
export interface Probe {
  /** Called with the address of every device the request reaches. */
  onHop: (address: string) => void;
  /** Called for every router whose NAT table the packet changed or used for a new entry. */
  onNat?: (deviceId: string, state: IpNatState) => void;
}

export type IpReachability = ((
  from: NetworkDevice,
  address: string,
  service?: { protocol: string; port: number },
  probe?: Probe,
) => boolean) & {
  /** The routes the device uses: one per destination, the best usable one, in table order. */
  activeRoutes: (device: NetworkDevice) => RouteEntry[];
  routingTable: (device: NetworkDevice) => RouteEntry[];
  connectedRoutes: (device: NetworkDevice) => RouteEntry[];
};

export function createIpReachability(ctx: L3Context): IpReachability {
  const ifacesOf = (device: NetworkDevice): Iface[] => {
    const out: Iface[] = [];
    if (device.type !== 'Switch') {
      for (const port of device.ports) {
        const ip = port.config.ipAddress;
        const prefix = port.config.subnetMask;
        if (!ip || typeof prefix !== 'number' || port.config.enabled === false || !ctx.isUp(port)) continue;
        const net = networkOf(ip, prefix);
        if (net !== null && parseIpv4(ip) !== null) out.push({ device, ip, prefix, net, port });
      }
    }
    for (const v of device.vlanifs ?? []) {
      if (!v.ipAddress || typeof v.subnetMask !== 'number' || v.enabled === false) continue;
      if (!vlanInterfaceUp(device, v.vlanId, ctx.isUp)) continue;
      const net = networkOf(v.ipAddress, v.subnetMask);
      if (net !== null) out.push({ device, ip: v.ipAddress, prefix: v.subnetMask, net, vlan: v.vlanId });
      for (const group of v.vrrp ?? []) {
        if (!group.virtualIp || typeof v.subnetMask !== 'number') continue;
        if (!isVrrpGroupMaster(device, v, group.id, group.virtualIp, ctx.devices, ctx.cables, switchesShareVlan)) continue;
        const virtualNet = networkOf(group.virtualIp, v.subnetMask);
        if (virtualNet !== null && virtualNet === net) {
          out.push({ device, ip: group.virtualIp, prefix: v.subnetMask, net: virtualNet, vlan: v.vlanId });
        }
      }
    }
    for (const sub of device.subinterfaces ?? []) {
      if (!sub.ipAddress || typeof sub.subnetMask !== 'number' || sub.enabled === false || sub.vlanId === undefined) continue;
      const parent = device.ports.find((port) => port.id === sub.parentPortId);
      if (!parent || parent.config.enabled === false || !ctx.isUp(parent)) continue;
      const net = networkOf(sub.ipAddress, sub.subnetMask);
      if (net !== null && parseIpv4(sub.ipAddress) !== null) {
        out.push({ device, ip: sub.ipAddress, prefix: sub.subnetMask, net, vlan: sub.vlanId, subif: sub });
      }
    }
    return out;
  };
  const cache = new Map<string, Iface[]>();
  const ifaces = (device: NetworkDevice): Iface[] => {
    const known = cache.get(device.id);
    if (known) return known;
    const made = ifacesOf(device);
    cache.set(device.id, made);
    return made;
  };


  const portBlocked = (device: NetworkDevice, port: NetworkPort): boolean => ctx.portBlocked?.(device, port) === true;

  const carriesVlan = (device: NetworkDevice, port: NetworkPort, vlan: number): boolean => {
    if (!ctx.isUp(port) || portBlocked(device, port)) return false;
    if (vlan !== 1 && !device.vlans.includes(vlan)) return false;
    if (port.config.mode === 'access') return (port.config.vlan ?? 1) === vlan;
    if (port.config.mode === 'trunk' || port.config.mode === 'hybrid') {
      return nativeVlanOf(port) === vlan || (port.config.allowedVlans ?? []).includes(vlan);
    }
    return false;
  };

  /** Two switches share a VLAN when a live, unblocked path carries that VLAN between them. */
  const switchesShareVlan = (from: NetworkDevice, to: NetworkDevice, vlan: number): boolean => {
    if (from.id === to.id) return true;
    const seen = new Set<string>();
    const queue: NetworkDevice[] = [];
    const enter = (sw: NetworkDevice): void => {
      if (sw.type !== 'Switch' || seen.has(sw.id)) return;
      seen.add(sw.id);
      queue.push(sw);
    };
    enter(from);
    while (queue.length > 0) {
      const sw = queue.shift() as NetworkDevice;
      if (sw.id === to.id) return true;
      for (const port of sw.ports) {
        if (!carriesVlan(sw, port, vlan)) continue;
        const peer = ctx.peerOf.get(`${sw.id}/${port.id}`);
        if (!peer || vlanAfterHop(port, peer.port, vlan) !== vlan || !carriesVlan(peer.device, peer.port, vlan)) continue;
        if (peer.device.id === to.id) return true;
        enter(peer.device);
      }
    }
    return false;
  };

  /** A host reaches a VLAN interface when its access VLAN can travel to that switch. */
  const reachesVlan = (from: NetworkDevice, fromPort: NetworkPort, target: NetworkDevice, vlan: number): boolean => {
    if (!ctx.isUp(fromPort) || portBlocked(from, fromPort)) return false;
    const first = ctx.peerOf.get(`${from.id}/${fromPort.id}`);
    if (!first || !ctx.isUp(first.port) || portBlocked(first.device, first.port)) return false;
    const seen = new Set<string>();
    const queue: NetworkDevice[] = [];
    const enter = (sw: NetworkDevice): void => {
      if (sw.type !== 'Switch' || seen.has(sw.id)) return;
      seen.add(sw.id);
      queue.push(sw);
    };
    if (first.device.id === target.id && carriesVlan(first.device, first.port, vlan)) return true;
    if (first.port.config.mode === 'access' && (first.port.config.vlan ?? 1) === vlan) enter(first.device);
    else if (carriesVlan(first.device, first.port, vlan)) enter(first.device);
    while (queue.length > 0) {
      const sw = queue.shift() as NetworkDevice;
      if (sw.id === target.id) return true;
      for (const port of sw.ports) {
        if (!carriesVlan(sw, port, vlan)) continue;
        const peer = ctx.peerOf.get(`${sw.id}/${port.id}`);
        if (!peer || !ctx.isUp(peer.port) || portBlocked(peer.device, peer.port)) continue;
        if (vlanAfterHop(port, peer.port, vlan) !== vlan) continue;
        if (peer.device.id === target.id && carriesVlan(peer.device, peer.port, vlan)) return true;
        enter(peer.device);
      }
    }
    return false;
  };

  /** Is interface j on the same segment as interface i (direct cable, switches in between, or VLAN interface)? */
  const attached = (i: Iface, j: Iface): boolean => {
    if (i.device.id === j.device.id) return false;
    if (i.subif || j.subif) {
      const [portSide, subSide] = i.port ? [i, j] : [j, i];
      if (!portSide.port || !subSide.subif || subSide.vlan === undefined) return false;
      const parent = subSide.device.ports.find((port) => port.id === subSide.subif?.parentPortId);
      return parent !== undefined && ctx.vlanReaches(portSide.device, subSide.device, parent, subSide.vlan);
    }
    if (i.port && j.port) return ctx.l2Reachable(i.device, j.device);
    const [portSide, vlanSide] = i.port ? [i, j] : [j, i];
    if (!portSide.port || vlanSide.vlan === undefined) return false;
    const peer = ctx.peerOf.get(`${portSide.device.id}/${portSide.port.id}`);
    if (
      peer !== undefined &&
      peer.device.id === vlanSide.device.id &&
      ctx.isUp(peer.port) &&
      peer.port.config.mode === 'access' &&
      (peer.port.config.vlan ?? 1) === vlanSide.vlan
    ) return true;
    return vlanSide.vlan !== undefined && reachesVlan(portSide.device, portSide.port, vlanSide.device, vlanSide.vlan);
  };

  const neighbourWithIp = (i: Iface, ip: string, nat: NatRun): Iface | undefined => {
    for (const d of ctx.devices) {
      for (const j of ifaces(d)) {
        if (j.ip === ip && j.net === i.net && j.prefix === i.prefix && attached(i, j)) return j;
      }
    }
    // A NAT address (pool or static) is answered by the router that holds its translation.
    for (const d of ctx.devices) {
      const state = natOf(nat, d);
      if (!state || translateInbound(state, ip) === undefined) continue;
      for (const j of ifaces(d)) {
        if (j.port && state.outsideIfaces.includes(j.port.id) && attached(i, j)) return j;
      }
    }
    return undefined;
  };

  /** Whether some device has this address on an interface, up or down. A next hop that nobody owns is left as it was: the packet is lost. */
  const addressOwned = (ip: string): boolean =>
    ctx.devices.some((d) =>
      d.ports.some((p) => p.config.ipAddress === ip) ||
      (d.vlanifs ?? []).some((v) => v.ipAddress === ip || (v.vrrp ?? []).some((g) => g.virtualIp === ip)) ||
      (d.subinterfaces ?? []).some((s) => s.ipAddress === ip),
    );

  interface Candidate {
    prefix: number;
    pre: number;
    metric: number;
    /** Connected interface the destination is on; null for a route through a next hop */
    via: Iface | null;
    nextHop: string;
  }
  const staticRoutes = (d: NetworkDevice): RouteEntry[] =>
    (d.routingTable ?? []).filter((r) => isRecord(r) && r.proto === 'Static');

  /** The metric of a stored route: its cost when it is a number. */
  const metricOf = (r: RouteEntry): number => (typeof r.cost === 'number' ? r.cost : 0);

  /** One forwarding step: where the packet goes next, or null when it cannot go on. */
  const step = (d: NetworkDevice, dst: string, nat: NatRun): { from: Iface; to: Iface } | null => {
    const mine = ifaces(d);
    const found: Candidate[] = [];
    for (const i of mine) {
      if (inside(dst, i.net, i.prefix)) found.push({ prefix: i.prefix, pre: CONNECTED_PREFERENCE, metric: 0, via: i, nextHop: dst });
    }
    for (const r of ctx.ospfRoutes?.(d) ?? []) {
      if (inside(dst, r.net, r.prefix)) {
        found.push({ prefix: r.prefix, pre: ospfPreference(d.vendor), metric: 0, via: null, nextHop: r.nextHop });
      }
    }
    for (const r of staticRoutes(d)) {
      if (typeof r.destination !== 'string' || typeof r.nextHop !== 'string' || typeof r.mask !== 'number') continue;
      const net = networkOf(r.destination, r.mask);
      if (net !== null && inside(dst, net, r.mask)) {
        found.push({ prefix: r.mask, pre: routePreference(r), metric: metricOf(r), via: null, nextHop: r.nextHop });
      }
    }
    if (d.defaultGateway) {
      found.push({ prefix: 0, pre: GATEWAY_PREFERENCE, metric: 0, via: null, nextHop: d.defaultGateway });
    }

    // Only candidates that can be used: the next hop must be a neighbour on an
    // up interface. A connected route is kept even if the far host does not
    // answer; that case ends the packet, as it always did.
    const usable: Array<{ candidate: Candidate; out: Iface; next: Iface | undefined }> = [];
    for (const candidate of found) {
      const out = candidate.via ?? mine.find((i) => inside(candidate.nextHop, i.net, i.prefix));
      if (!out) continue;
      const next = neighbourWithIp(out, candidate.nextHop, nat);
      if (!next && candidate.via === null && addressOwned(candidate.nextHop)) continue;
      usable.push({ candidate, out, next });
    }
    if (usable.length === 0) return null;
    // Array.prototype.sort is stable, so equal routes keep the order built above.
    usable.sort((a, b) => compareRoutes(a.candidate, b.candidate));
    const best = usable[0];
    return best.next ? { from: best.out, to: best.next } : null;
  };

  /** The name a console prints for an interface. */
  const ifaceName = (d: NetworkDevice, i: Iface): string =>
    i.subif?.id ?? i.port?.name ?? `${d.vendor === 'Cisco' ? 'Vlan' : 'Vlanif'}${i.vlan}`;

  /**
   * Connected routes, worked out from the interfaces as they are now: they are
   * never stored, so they follow an address, a shutdown or a removed cable.
   */
  const connectedRoutes = (d: NetworkDevice): RouteEntry[] => {
    const nets = ifaces(d).map((i) => ({ net: i.net, prefix: i.prefix, ip: i.ip, name: ifaceName(d, i) }));
    for (const trunk of d.ethTrunks ?? []) {
      const { ipAddress: ip, subnetMask: prefix } = trunk;
      if (!ip || typeof prefix !== 'number' || trunk.enabled === false) continue;
      const net = networkOf(ip, prefix);
      const up = d.ports.some((p) => trunk.members.includes(p.id) && ctx.isUp(p));
      if (net !== null && up) nets.push({ net, prefix, ip, name: trunk.name });
    }
    return nets.map((n) => ({
      destination: n.net, mask: n.prefix, proto: 'Direct', pre: CONNECTED_PREFERENCE, cost: 0, nextHop: n.ip, interface: n.name,
    }));
  };

  /** The routes in use: a connected route while its interface is up, a static one while its next hop answers. */
  const activeRoutes = (d: NetworkDevice): RouteEntry[] => {
    // A stored connected route (older saves) is ignored: the interfaces say what is connected.
    const table = [...connectedRoutes(d), ...(d.routingTable ?? []).filter((r) => r.proto !== 'Direct')];
    const mine = ifaces(d);
    const gatewayUsable = (r: RouteEntry): boolean => {
      if (typeof r.nextHop !== 'string') return false;
      const out = mine.find((i) => inside(r.nextHop, i.net, i.prefix));
      return out !== undefined && (neighbourWithIp(out, r.nextHop, new Map()) !== undefined || !addressOwned(r.nextHop));
    };
    const usable = (r: RouteEntry): boolean => {
      if (r.proto === 'Static') return gatewayUsable(r);
      return true;
    };
    const rank = (r: RouteEntry) => ({ prefix: r.mask, pre: routePreference(r), metric: metricOf(r) });
    const best = new Map<string, RouteEntry>();
    for (const r of table) {
      if (!usable(r)) continue;
      const key = `${r.destination}/${r.mask}`;
      const current = best.get(key);
      if (!current || compareRoutes(rank(r), rank(current)) < 0) best.set(key, r);
    }
    return table.filter((r) => best.get(`${r.destination}/${r.mask}`) === r);
  };

  const owns = (d: NetworkDevice, ip: string): boolean => ifaces(d).some((i) => i.ip === ip);

  /**
   * Follows one packet. Returns the device that received it and the source
   * address it carried there (changed when a router translated it), or null
   * when it is lost, denied, or refused by NAT.
   */
  const send = (
    from: NetworkDevice,
    srcIp: string,
    dstIp: string,
    flow: Flow,
    nat: NatRun,
    origin: string,
    onHop?: (address: string) => void,
  ): { device: NetworkDevice; srcSeen: string; dstSeen: string } | null => {
    let here = from;
    let arrived: string | null = null;
    let src = srcIp;
    let dst = dstIp;
    for (let hops = 0; hops < MAX_HOPS; hops += 1) {
      const state = natOf(nat, here);
      // A reply to an outside address is translated back before routing.
      if (state && arrived !== null && state.outsideIfaces.includes(arrived)) {
        const back = translateInbound(state, dst, origin);
        if (back) dst = back.inside;
      }
      if (owns(here, dst)) return { device: here, srcSeen: src, dstSeen: dst };
      const next = step(here, dst, nat);
      if (!next) return null;
      if (next.from.port) {
        const verdict = aclDecision(here.aclRules, next.from.port.id, 'out', src, dst, flow.protocol, flow.srcPort, flow.dstPort);
        if (verdict?.action === 'deny') return null;
      }
      if (next.to.port) {
        const verdict = aclDecision(next.to.device.aclRules, next.to.port.id, 'in', src, dst, flow.protocol, flow.srcPort, flow.dstPort);
        if (verdict?.action === 'deny') return null;
      }
      // Inside to outside: the source is translated on the way out.
      if (state && arrived !== null && next.from.port && state.insideIfaces.includes(arrived) && state.outsideIfaces.includes(next.from.port.id)) {
        const out = translateOutbound(state, src, (id) => here.ports.find((p) => p.id === id)?.config.ipAddress);
        if (!out.ok) return null;
        nat.set(here.id, out.state);
        src = out.translation.outside;
      }
      here = next.to.device;
      onHop?.(next.to.ip);
      arrived = next.to.port?.id ?? null;
    }
    return null;
  };

  /** A ping succeeds when the request arrives and the reply finds its way back. */
  const reachable = (
    from: NetworkDevice,
    address: string,
    service?: { protocol: string; port: number },
    probe?: Probe,
  ): boolean => {
    // One NAT table per check: translations made for the request serve the reply.
    // The lab checks save nothing; a console command is told what changed.
    const nat: NatRun = new Map();
    const own = (probe && step(from, address, nat)?.from) ?? ifaces(from)[0];
    if (!own) return false;
    const request: Flow = service ? { protocol: service.protocol, srcPort: CLIENT_PORT, dstPort: service.port } : {};
    const reply: Flow = service ? { protocol: service.protocol, srcPort: service.port, dstPort: CLIENT_PORT } : {};
    const target = send(from, own.ip, address, request, nat, own.ip, probe?.onHop);
    // A translation exists as soon as the packet left, even when no reply comes back.
    for (const [deviceId, state] of nat) probe?.onNat?.(deviceId, state);
    if (!target) return false;
    const back = send(target.device, target.dstSeen, target.srcSeen, reply, nat, own.ip);
    return back !== null && back.device === from;
  };

  /** The routing table as the consoles print it, in address order. */
  const routingTable = (d: NetworkDevice): RouteEntry[] => {
    const mine = ifaces(d);
    const learned: RouteEntry[] = [];
    for (const r of ctx.ospfRoutes?.(d) ?? []) {
      const out = mine.find((i) => inside(r.nextHop, i.net, i.prefix));
      if (!out) continue;
      learned.push({
        destination: r.net,
        mask: r.prefix,
        proto: 'OSPF',
        pre: ospfPreference(d.vendor),
        cost: r.cost ?? 1,
        nextHop: r.nextHop,
        interface: ifaceName(d, out),
      });
    }
    const rank = (r: RouteEntry) => ({ prefix: r.mask, pre: routePreference(r), metric: metricOf(r) });
    const same = (a: RouteEntry, b: RouteEntry): boolean => a.destination === b.destination && a.mask === b.mask;
    const stored = activeRoutes(d);
    // One route per destination; a stored route wins a tie, as in forwarding it is the lower preference.
    const added = learned.filter((o) => !stored.some((r) => same(r, o) && compareRoutes(rank(r), rank(o)) <= 0));
    const order = (r: RouteEntry): number => parseIpv4(r.destination) ?? 0;
    return [...stored.filter((r) => !added.some((o) => same(r, o))), ...added].sort(
      (a, b) => order(a) - order(b) || a.mask - b.mask,
    );
  };

  return Object.assign(reachable, { activeRoutes, routingTable, connectedRoutes });
}
