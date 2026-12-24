/**
 * DHCP address arithmetic and pool allocation (pure functions, no store access).
 */

import type { DhcpPool } from '../../../../../types/NetworkTypes.js';

const IPV4_PART = /^\d{1,3}$/;

/** Dotted IPv4 to a 32-bit unsigned integer, or null when the text is not an address. */
export const ipToInt = (ip: string): number | null => {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!IPV4_PART.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = value * 256 + octet;
  }
  return value;
};

export const intToIp = (value: number): string =>
  [24, 16, 8, 0].map((shift) => Math.floor(value / 2 ** shift) % 256).join('.');

/** Accepts a prefix length (24, /24) or a dotted mask (255.255.255.0). Returns the prefix length or null. */
export const maskToCidr = (mask: string | number): number | null => {
  if (typeof mask === 'number') return Number.isInteger(mask) && mask >= 0 && mask <= 32 ? mask : null;
  const text = mask.trim().replace(/^\//, '');
  if (/^\d{1,2}$/.test(text)) {
    const cidr = Number(text);
    return cidr <= 32 ? cidr : null;
  }
  const value = ipToInt(text);
  if (value === null) return null;
  const bits = value.toString(2).padStart(32, '0');
  // A valid dotted mask is a run of ones followed by zeros.
  if (!/^1*0*$/.test(bits)) return null;
  return bits.split('').filter((bit) => bit === '1').length;
};

export const cidrToMask = (cidr: number): string => {
  const mask = cidr === 0 ? 0 : (0xffffffff << (32 - cidr)) >>> 0;
  return intToIp(mask >>> 0);
};

export const networkOf = (ip: string, cidr: number): string | null => {
  const value = ipToInt(ip);
  if (value === null) return null;
  const size = 2 ** (32 - cidr);
  return intToIp(Math.floor(value / size) * size);
};

/** An excluded range as numbers. A single address has start === end. */
export interface AddressRange {
  start: number;
  end: number;
}

/** Parses "A", "A B" (Huawei style) or "A-B" (Cisco style) into a range, or null. */
export const parseRange = (text: string[]): AddressRange | null => {
  const joined = text.join(' ').trim().replace(/\s*-\s*/, ' ');
  const [first, second] = joined.split(/\s+/);
  const start = ipToInt(first ?? '');
  if (start === null) return null;
  const end = second === undefined ? start : ipToInt(second);
  if (end === null || end < start) return null;
  return { start, end };
};

export const rangeFromSpec = (spec: string): AddressRange | null => parseRange(spec.split(/[\s-]+/));

export const inRanges = (value: number, ranges: AddressRange[]): boolean =>
  ranges.some((range) => value >= range.start && value <= range.end);

/** Excluded entries stored on a pool, as ranges. Invalid entries are ignored. */
export const excludedRanges = (pool: DhcpPool): AddressRange[] =>
  (pool.excluded ?? []).map(rangeFromSpec).filter((range): range is AddressRange => range !== null);

/**
 * The first address a client can lease from the pool: inside the network, not the network or
 * broadcast address, not the gateway, not excluded and not already leased. Null when the pool is
 * exhausted or not configured.
 */
export const nextFreeAddress = (pool: DhcpPool, reserved: string[] = []): string | null => {
  if (!pool.network || !pool.mask) return null;
  const base = ipToInt(pool.network);
  if (base === null) return null;
  const size = 2 ** (32 - pool.mask);
  const taken = new Set<number>([
    ...(pool.usedIps ?? []).map(ipToInt).filter((v): v is number => v !== null),
    ...reserved.map(ipToInt).filter((v): v is number => v !== null),
  ]);
  if (pool.gateway) {
    const gw = ipToInt(pool.gateway);
    if (gw !== null) taken.add(gw);
  }
  const ranges = excludedRanges(pool);
  const network = Math.floor(base / size) * size;
  for (let host = network + 1; host < network + size - 1; host += 1) {
    if (taken.has(host) || inRanges(host, ranges)) continue;
    return intToIp(host);
  }
  return null;
};

/** True when the address sits in the pool's network. */
export const inPoolNetwork = (pool: DhcpPool, address: string): boolean => {
  if (!pool.network || !pool.mask) return false;
  const value = ipToInt(address);
  const base = ipToInt(pool.network);
  if (value === null || base === null) return false;
  const size = 2 ** (32 - pool.mask);
  return Math.floor(value / size) === Math.floor(base / size);
};
