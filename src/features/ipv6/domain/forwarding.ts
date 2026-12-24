/**
 * Hop-by-hop IPv6 forwarding for the simulator, and the ping built on it.
 * A packet is followed from device to device. A host sends to its gateway
 * unless the destination is on its own prefix. A router needs
 * `ipv6 unicast-routing` to forward, and picks the longest matching prefix
 * among its connected networks and its static routes. Ping needs the request
 * to arrive and the reply to come back.
 */

import type { NetworkCable, NetworkDevice } from '../../../types/NetworkTypes';
import {
  globalAddressOf,
  isHost,
  ipv6Of,
  linkedThroughSwitches,
  localAddresses,
  ownsAddress,
  parseStaticRoute,
  routeMatches,
} from './model';
import { formatIpv6, parseIpv6, type Groups } from './address';

export const MAX_HOPS = 16;

export interface Ipv6Topology {
  devices: NetworkDevice[];
  /** True when the two devices share a link (see linkedThroughSwitches). */
  linked: (a: string, b: string) => boolean;
}

export function topologyFor(devices: NetworkDevice[], cables: NetworkCable[]): Ipv6Topology {
  return { devices, linked: linkedThroughSwitches(devices, cables) };
}

export type WalkResult =
  | { ok: true; path: string[] }
  | { ok: false; path: string[]; reason: string };

/** Sends a packet from `startId` to `dst` and reports the devices it crossed. */
export function forward(topo: Ipv6Topology, startId: string, dst: Groups): WalkResult {
  const byId = new Map(topo.devices.map((d) => [d.id, d] as const));
  const start = byId.get(startId);
  if (!start) return { ok: false, path: [], reason: 'unknown device' };

  const path = [startId];
  const ownerOf = (from: string, target: Groups): NetworkDevice | undefined =>
    topo.devices.find((d) => d.id !== from && topo.linked(from, d.id) && ownsAddress(d, target));

  let cur = start;
  for (let step = 0; step <= MAX_HOPS; step += 1) {
    if (ownsAddress(cur, dst)) return { ok: true, path };
    if (step > 0 && !ipv6Of(cur).ipv6UnicastRouting) {
      return { ok: false, path, reason: `${cur.hostname} does not forward IPv6 (no ipv6 unicast-routing)` };
    }

    // Best route: longest prefix; on a tie the connected network wins.
    let best: { length: number; nextHop?: Groups } | null = null;
    for (const a of localAddresses(cur)) {
      if (!a.connected || !a.up) continue;
      if (routeMatches(dst, a.groups, a.length) && (!best || a.length > best.length)) {
        best = { length: a.length };
      }
    }
    const host = isHost(cur);
    if (host) {
      const gw = ipv6Of(cur).ipv6DefaultGateway;
      if (gw) {
        const g = parseIpv6(gw);
        // The gateway is a default route: used only when nothing else matches.
        if (g.ok && !best) best = { length: 0, nextHop: g.value };
      }
    } else {
      for (const text of ipv6Of(cur).ipv6Routes ?? []) {
        const r = parseStaticRoute(text);
        if (!r.ok) continue;
        if (routeMatches(dst, r.value.network, r.value.length) && (!best || r.value.length > best.length)) {
          best = { length: r.value.length, nextHop: r.value.nextHop };
        }
      }
    }
    if (!best) return { ok: false, path, reason: `no route to ${formatIpv6(dst)} on ${cur.hostname}` };

    if (!best.nextHop) {
      // Destination is on a connected network: deliver to the device that owns it.
      const owner = ownerOf(cur.id, dst);
      if (!owner) return { ok: false, path, reason: `${formatIpv6(dst)} is not reachable on the link` };
      path.push(owner.id);
      return { ok: true, path };
    }

    const next = ownerOf(cur.id, best.nextHop);
    if (!next) return { ok: false, path, reason: `next hop ${formatIpv6(best.nextHop)} is not reachable` };
    path.push(next.id);
    cur = next;
  }
  return { ok: false, path, reason: 'too many hops' };
}

export interface Ipv6PingResult {
  output: string[];
  /** Devices the request and reply crossed, for highlighting. */
  path?: string[];
  ok: boolean;
}

/** Ping by IPv6 address: request walk from the source, reply walk from the target. */
export function ping6(topo: Ipv6Topology, sourceId: string, target: string): Ipv6PingResult {
  const parsed = parseIpv6(target);
  if (!parsed.ok) return { ok: false, output: [`  ${parsed.error}`] };
  const dst = parsed.value;
  const src = topo.devices.find((d) => d.id === sourceId);
  if (!src) return { ok: false, output: ['  Request time out (unknown source).'] };

  const srcAddr = globalAddressOf(src);
  if (!srcAddr) return { ok: false, output: ['  Error: no IPv6 address configured on this host.'] };

  const out = [`  PING6 ${formatIpv6(dst)}: 56 data bytes`];
  const request = forward(topo, sourceId, dst);
  if (!request.ok) {
    out.push(`  Request time out (${request.reason}).`);
    return { ok: false, output: out, path: request.path };
  }
  const targetId = request.path[request.path.length - 1];
  const reply = forward(topo, targetId, srcAddr);
  if (!reply.ok) {
    out.push(`  Request time out (reply: ${reply.reason}).`);
    return { ok: false, output: out, path: [...request.path, ...reply.path.slice(1)] };
  }

  const hops = request.path.length - 1 + reply.path.length - 1;
  const ms = 10 + hops * 5;
  out.push(`  Reply from ${formatIpv6(dst)}: bytes=56 time=${ms} ms`);
  out.push('  --- ping statistics ---');
  out.push('    1 packet(s) transmitted, 1 packet(s) received, 0.00% packet loss');
  return { ok: true, output: out, path: request.path };
}
