import { isRecord } from '../../../utils/guards';
import { formatIpv4, parseIpv4 } from '../../../utils/ipv4';

/**
 * NAT state of one router (Cisco IOS style). Pure data and pure helpers:
 * nothing here reads the store or the clock. Saved topologies may carry any
 * value in this field, so every stored field is rebuilt by `readIpNat`.
 */

export const NAT_LIMITS = {
  pools: 16,
  statics: 64,
  dynamics: 16,
  aclLines: 100,
  poolAddresses: 256,
  translations: 256,
} as const;

export interface NatPool {
  name: string;
  first: string;
  last: string;
  prefix: number;
}

export interface NatStatic {
  inside: string;
  outside: string;
}

export interface NatDynamic {
  acl: number;
  /** Pool name, when the rule translates into a pool. */
  pool?: string;
  /** Outside interface name, when the rule uses the interface address (PAT only). */
  iface?: string;
  overload: boolean;
}

export interface NatAclLine {
  list: number;
  action: 'permit' | 'deny';
  address: string;
  wildcard: string;
}

export interface NatTranslation {
  kind: 'static' | 'dynamic';
  inside: string;
  outside: string;
  /** Port number of a PAT entry; absent for one-to-one entries. */
  port?: number;
}

export interface IpNatState {
  /** Port ids of interfaces marked `ip nat inside`. */
  insideIfaces: string[];
  /** Port ids of interfaces marked `ip nat outside`. */
  outsideIfaces: string[];
  pools: NatPool[];
  statics: NatStatic[];
  dynamics: NatDynamic[];
  acl: NatAclLine[];
  translations: NatTranslation[];
}

export const emptyIpNat = (): IpNatState => ({
  insideIfaces: [],
  outsideIfaces: [],
  pools: [],
  statics: [],
  dynamics: [],
  acl: [],
  translations: [],
});

/** True when the state holds no NAT configuration at all (so output stays unchanged). */
export const hasNatConfig = (state: IpNatState | undefined): boolean =>
  !!state &&
  (state.insideIfaces.length > 0 ||
    state.outsideIfaces.length > 0 ||
    state.pools.length > 0 ||
    state.statics.length > 0 ||
    state.dynamics.length > 0 ||
    state.acl.length > 0 ||
    state.translations.length > 0);

const MAX_NAME = 32;
const MAX_ID = 48;

const readList = <T>(value: unknown, max: number, read: (item: unknown) => T | undefined): T[] => {
  if (!Array.isArray(value)) return [];
  const out: T[] = [];
  for (const item of value.slice(0, max)) {
    const parsed = read(item);
    if (parsed !== undefined) out.push(parsed);
  }
  return out;
};

const readText = (value: unknown, max: number): string | undefined =>
  typeof value === 'string' && value.length > 0 && value.length <= max ? value : undefined;

const readAddress = (value: unknown): string | undefined => {
  const text = readText(value, 15);
  return text !== undefined && parseIpv4(text) !== null ? text : undefined;
};

const readSmallInt = (value: unknown, min: number, max: number): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : undefined;

/**
 * Rebuilds the NAT state from a saved value. Anything malformed is dropped
 * field by field, so an old or damaged save still opens. Returns undefined when
 * the field is absent or not an object.
 */
export function readIpNat(value: unknown): IpNatState | undefined {
  if (!isRecord(value)) return undefined;
  const state = emptyIpNat();
  state.insideIfaces = readList(value.insideIfaces, NAT_LIMITS.pools * 4, (item) => readText(item, MAX_ID));
  state.outsideIfaces = readList(value.outsideIfaces, NAT_LIMITS.pools * 4, (item) => readText(item, MAX_ID));
  state.pools = readList(value.pools, NAT_LIMITS.pools, (item) => {
    if (!isRecord(item)) return undefined;
    const name = readText(item.name, MAX_NAME);
    const first = readAddress(item.first);
    const last = readAddress(item.last);
    const prefix = readSmallInt(item.prefix, 0, 32);
    return name && first && last && prefix !== undefined ? { name, first, last, prefix } : undefined;
  });
  state.statics = readList(value.statics, NAT_LIMITS.statics, (item) => {
    if (!isRecord(item)) return undefined;
    const inside = readAddress(item.inside);
    const outside = readAddress(item.outside);
    return inside && outside ? { inside, outside } : undefined;
  });
  state.dynamics = readList(value.dynamics, NAT_LIMITS.dynamics, (item) => {
    if (!isRecord(item)) return undefined;
    const acl = readSmallInt(item.acl, 1, 99);
    if (acl === undefined || typeof item.overload !== 'boolean') return undefined;
    const pool = item.pool === undefined ? undefined : readText(item.pool, MAX_NAME);
    const iface = item.iface === undefined ? undefined : readText(item.iface, MAX_ID);
    if (item.pool !== undefined && pool === undefined) return undefined;
    if (item.iface !== undefined && iface === undefined) return undefined;
    if ((pool === undefined) === (iface === undefined)) return undefined;
    return { acl, overload: item.overload, ...(pool ? { pool } : {}), ...(iface ? { iface } : {}) };
  });
  state.acl = readList(value.acl, NAT_LIMITS.aclLines, (item) => {
    if (!isRecord(item)) return undefined;
    const list = readSmallInt(item.list, 1, 99);
    const address = readAddress(item.address);
    const wildcard = readAddress(item.wildcard);
    const action = item.action === 'permit' || item.action === 'deny' ? item.action : undefined;
    return list !== undefined && address && wildcard && action ? { list, action, address, wildcard } : undefined;
  });
  state.translations = readList(value.translations, NAT_LIMITS.translations, (item) => {
    if (!isRecord(item)) return undefined;
    const kind = item.kind === 'static' || item.kind === 'dynamic' ? item.kind : undefined;
    const inside = readAddress(item.inside);
    const outside = readAddress(item.outside);
    const port = item.port === undefined ? undefined : readSmallInt(item.port, 1, 65535);
    if (!kind || !inside || !outside || (item.port !== undefined && port === undefined)) return undefined;
    return port === undefined ? { kind, inside, outside } : { kind, inside, outside, port };
  });
  return state;
}

const toInt = (dotted: string): number => (parseIpv4(dotted) ?? 0) >>> 0;

/** True when the address matches the access-list line's network and wildcard mask. */
export const lineMatches = (line: NatAclLine, ip: string): boolean => {
  const wild = toInt(line.wildcard);
  const keep = ~wild >>> 0;
  return ((toInt(ip) & keep) >>> 0) === ((toInt(line.address) & keep) >>> 0);
};

/**
 * Standard access list: the first matching line decides; with no match the
 * list denies (implicit deny at the end).
 */
export const aclPermits = (acl: readonly NatAclLine[], list: number, ip: string): boolean => {
  for (const line of acl) {
    if (line.list === list && lineMatches(line, ip)) return line.action === 'permit';
  }
  return false;
};

/** Every address from first to last, inclusive; bounded by the pool limit. */
export const poolRange = (pool: NatPool): string[] | null => {
  const first = parseIpv4(pool.first);
  const last = parseIpv4(pool.last);
  if (first === null || last === null || last < first) return null;
  const count = last - first + 1;
  if (count > NAT_LIMITS.poolAddresses) return null;
  const out: string[] = [];
  for (let value = first; value <= last; value += 1) out.push(formatIpv4(value));
  return out;
};
