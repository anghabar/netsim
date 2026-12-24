/**
 * IPv6 state on the simulator's devices and interfaces, read from the stored
 * configuration. The fields are optional so that topologies saved before IPv6
 * existed still open and behave as before.
 */

import type { NetworkCable, NetworkDevice, NetworkPort } from '../../../types/NetworkTypes';
import {
  eui64Address,
  formatIpv6,
  formatPrefix,
  inPrefix,
  isLinkLocal,
  linkLocalFromMac,
  networkOf,
  parseIpv6,
  parseMac,
  parsePrefix,
  type Groups,
  type Result,
} from './address';

/** Device-level IPv6 settings. */
export interface Ipv6DeviceFields {
  /** `ipv6 unicast-routing` on a router. */
  ipv6UnicastRouting?: boolean;
  /** Static routes as typed after `ipv6 route`, e.g. "2001:db8:2::/64 2001:db8:1::2". */
  ipv6Routes?: string[];
  /** Gateway of a PC, e.g. "2001:db8:1::1". */
  ipv6DefaultGateway?: string;
}

/** Interface-level IPv6 settings: the argument text of each `ipv6 ...` line. */
export interface Ipv6PortFields {
  /** e.g. "2001:db8::1/64", "2001:db8:1::/64 eui-64", "fe80::1 link-local", "enable". */
  ipv6Addresses?: string[];
}

export const MAX_IPV6_ENTRIES = 16;
export const MAX_IPV6_ROUTES = 64;

export const ipv6Of = (device: NetworkDevice): Ipv6DeviceFields => device as NetworkDevice & Ipv6DeviceFields;
export const ipv6PortOf = (port: NetworkPort): Ipv6PortFields => port.config as NetworkPort['config'] & Ipv6PortFields;

export const isHost = (device: NetworkDevice): boolean => device.type === 'PC' || device.model === 'PC';

/** Parses one interface argument text (the part after `ipv6 address`). */
export type InterfaceAddress = { text: string; groups: Groups; length: number; kind: 'static' | 'eui-64' | 'link-local' };

/** Console form of the parser: every error line starts with "% " like IOS. */
export function parseInterfaceAddress(words: string[]): Result<InterfaceAddress> {
  const r = parseInterfaceAddressText(words);
  if (r.ok) return r;
  return { ok: false, error: r.error.startsWith('% ') ? r.error : `% ${r.error}` };
}

function parseInterfaceAddressText(words: string[]): Result<InterfaceAddress> {
  if (words.length === 1 && words[0].includes('/')) {
    const p = parsePrefix(words[0]);
    if (!p.ok) return p;
    if (p.value.groups[0] >= 0xff00 && p.value.groups[0] <= 0xffff) return { ok: false, error: '% Multicast address cannot be an interface address.' };
    const text = `${formatIpv6(p.value.groups)}/${p.value.length}`;
    return { ok: true, value: { text, groups: p.value.groups, length: p.value.length, kind: 'static' } };
  }
  if (words.length === 2 && words[1] === 'eui-64') {
    const p = parsePrefix(words[0]);
    if (!p.ok) return p;
    if (p.value.length !== 64) return { ok: false, error: '% eui-64 needs a /64 prefix.' };
    const groups = networkOf(p.value.groups, 64);
    return { ok: true, value: { text: `${formatIpv6(groups)}/64 eui-64`, groups, length: 64, kind: 'eui-64' } };
  }
  if (words.length === 2 && words[1] === 'link-local') {
    if (words[0].includes('/')) return { ok: false, error: '% A link-local address has no prefix length.' };
    const a = parseIpv6(words[0]);
    if (!a.ok) return a;
    if (!isLinkLocal(a.value)) return { ok: false, error: '% Link-local addresses are in fe80::/10.' };
    return { ok: true, value: { text: `${formatIpv6(a.value)} link-local`, groups: a.value, length: 10, kind: 'link-local' } };
  }
  return {
    ok: false,
    error: '% Invalid input. Use: ipv6 address <addr>/<len> | <prefix>/64 eui-64 | <addr> link-local',
  };
}

export interface LocalAddress {
  portId: string;
  portName: string;
  groups: Groups;
  /** Length of the connected prefix (for link-local, 10). */
  length: number;
  connected: boolean;
  linkLocal: boolean;
  up: boolean;
  /** The configured text that produced it, for display. */
  source: string;
}

/** The port takes part in forwarding: link up and not shut down. */
export const portIsUp = (port: NetworkPort): boolean => port.status === 'up' && port.config.enabled !== false;

/** Every IPv6 address a device has, with its connected prefix. */
export function localAddresses(device: NetworkDevice): LocalAddress[] {
  const out: LocalAddress[] = [];
  const mac = device.macAddress ? parseMac(device.macAddress) : null;
  for (const port of device.ports) {
    const entries = ipv6PortOf(port).ipv6Addresses ?? [];
    for (const entry of entries) {
      const base = { portId: port.id, portName: port.name, up: portIsUp(port), source: entry };
      if (entry === 'enable') {
        if (mac?.ok) out.push({ ...base, groups: linkLocalFromMac(mac.value), length: 10, connected: false, linkLocal: true });
        continue;
      }
      const parsed = parseInterfaceAddress(entry.split(' '));
      if (!parsed.ok) continue;
      const { groups, length, kind } = parsed.value;
      if (kind === 'link-local') {
        out.push({ ...base, groups, length, connected: false, linkLocal: true });
      } else if (kind === 'eui-64') {
        if (!mac?.ok) continue;
        const addr = eui64Address(groups, 64, mac.value);
        if (addr.ok) out.push({ ...base, groups: addr.value, length: 64, connected: true, linkLocal: false });
      } else {
        out.push({ ...base, groups, length, connected: true, linkLocal: false });
      }
    }
  }
  return out;
}

export const sameGroups = (a: Groups, b: Groups): boolean => a.every((g, i) => g === b[i]);

/** True when the device has the address on an interface that is up. */
export function ownsAddress(device: NetworkDevice, groups: Groups): boolean {
  return localAddresses(device).some((a) => a.up && sameGroups(a.groups, groups));
}

/** Global (non link-local) address to use as the source of a host's packets. */
export function globalAddressOf(device: NetworkDevice): Groups | null {
  const found = localAddresses(device).find((a) => a.up && a.connected);
  return found ? found.groups : null;
}

/** Parses a stored static route "prefix/len nexthop". */
export function parseStaticRoute(text: string): Result<{ network: Groups; length: number; nextHop: Groups; prefixText: string }> {
  const words = text.trim().split(/\s+/);
  if (words.length !== 2) return { ok: false, error: `Route "${text}" needs a prefix and a next hop.` };
  const prefix = parsePrefix(words[0]);
  if (!prefix.ok) return prefix;
  const nh = parseIpv6(words[1]);
  if (!nh.ok) return nh;
  const network = networkOf(prefix.value.groups, prefix.value.length);
  return {
    ok: true,
    value: {
      network,
      length: prefix.value.length,
      nextHop: nh.value,
      prefixText: formatPrefix(prefix.value.groups, prefix.value.length),
    },
  };
}

export const routeMatches = (dst: Groups, network: Groups, length: number): boolean => inPrefix(dst, network, length);

/** True when the device has a static route with exactly this prefix and next hop (texts are normalised first). */
export function hasIpv6Route(device: NetworkDevice, prefix: string, nextHop: string): boolean {
  const p = parsePrefix(prefix);
  const nh = parseIpv6(nextHop);
  if (!p.ok || !nh.ok) return false;
  const wanted = `${formatPrefix(p.value.groups, p.value.length)} ${formatIpv6(nh.value)}`;
  return (ipv6Of(device).ipv6Routes ?? []).includes(wanted);
}

/** Cable graph: two devices are on the same link when only switches lie between them. */
export function linkedThroughSwitches(devices: NetworkDevice[], cables: NetworkCable[]): (a: string, b: string) => boolean {
  const byId = new Map(devices.map((d) => [d.id, d] as const));
  const adjacent = new Map<string, Set<string>>();
  const add = (x: string, y: string) => {
    if (!adjacent.has(x)) adjacent.set(x, new Set());
    adjacent.get(x)!.add(y);
  };
  for (const cable of cables) {
    const sd = byId.get(cable.sourceDeviceId);
    const td = byId.get(cable.targetDeviceId);
    if (!sd || !td) continue;
    const sp = sd.ports.find((p) => p.id === cable.sourcePortId);
    const tp = td.ports.find((p) => p.id === cable.targetPortId);
    if (!sp || !tp || !portIsUp(sp) || !portIsUp(tp)) continue;
    add(sd.id, td.id);
    add(td.id, sd.id);
  }
  const cache = new Map<string, Set<string>>();
  const reach = (from: string): Set<string> => {
    const hit = cache.get(from);
    if (hit) return hit;
    const seen = new Set<string>([from]);
    const queue = [from];
    const result = new Set<string>();
    while (queue.length) {
      const cur = queue.shift()!;
      for (const next of adjacent.get(cur) ?? []) {
        if (seen.has(next)) continue;
        seen.add(next);
        const dev = byId.get(next);
        if (!dev) continue;
        result.add(next);
        // Only switches pass frames on; a router or host is an end of the link.
        if (dev.type === 'Switch') queue.push(next);
      }
    }
    cache.set(from, result);
    return result;
  };
  return (a, b) => a !== b && reach(a).has(b);
}
