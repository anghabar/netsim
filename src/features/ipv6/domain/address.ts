/**
 * IPv6 address arithmetic for the simulator. Pure functions only: no store, no
 * DOM, no randomness. Input is untrusted (typed in a console or read from a
 * saved file), so every entry point checks the length first and returns a
 * readable error instead of throwing.
 */

/** Longest text accepted for one address (39 characters for the longest form). */
export const MAX_ADDRESS_TEXT = 45;
/** Longest text accepted for "address/length". */
export const MAX_PREFIX_TEXT = 49;

export type Groups = readonly [number, number, number, number, number, number, number, number];

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = <T>(error: string): Result<T> => ({ ok: false, error });

const HEX_GROUP = /^[0-9a-fA-F]{1,4}$/;
const IPV4_TAIL = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/** Parses an IPv6 address (RFC 4291 text forms, with an optional dotted IPv4 tail). */
export function parseIpv6(text: string): Result<Groups> {
  if (typeof text !== 'string') return fail('Address must be text.');
  if (text.length === 0) return fail('Address is empty.');
  if (text.length > MAX_ADDRESS_TEXT) return fail('Address is too long.');
  if (/[^0-9a-fA-F:.]/.test(text)) return fail(`Invalid character in address "${text}".`);

  const doubleColon = text.split('::');
  if (doubleColon.length > 2) return fail('Only one "::" is allowed.');

  const parseHalf = (half: string): Result<number[]> => {
    if (half === '') return ok([]);
    const parts = half.split(':');
    const out: number[] = [];
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i];
      const isLast = i === parts.length - 1;
      if (isLast && part.includes('.')) {
        const m = IPV4_TAIL.exec(part);
        if (!m) return fail(`Invalid IPv4 part in "${text}".`);
        const octets = m.slice(1).map(Number);
        if (octets.some((o) => o > 255)) return fail(`Invalid IPv4 part in "${text}".`);
        out.push((octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]);
        continue;
      }
      if (!HEX_GROUP.test(part)) return fail(`Invalid group "${part}" in "${text}".`);
      out.push(Number.parseInt(part, 16));
    }
    return ok(out);
  };

  if (doubleColon.length === 1) {
    const whole = parseHalf(text);
    if (!whole.ok) return whole;
    if (whole.value.length !== 8) return fail(`Address "${text}" must have 8 groups.`);
    return ok(whole.value as unknown as Groups);
  }

  const [head, tail] = doubleColon;
  const left = parseHalf(head);
  if (!left.ok) return left;
  const right = parseHalf(tail);
  if (!right.ok) return right;
  const used = left.value.length + right.value.length;
  if (used > 7) return fail(`"::" must stand for at least one group in "${text}".`);
  const zeros = new Array<number>(8 - used).fill(0);
  return ok([...left.value, ...zeros, ...right.value] as unknown as Groups);
}

/** RFC 5952 text: lower case, no leading zeros, longest run of two or more zero groups becomes "::". */
export function formatIpv6(groups: Groups): string {
  let bestStart = -1;
  let bestLen = 0;
  for (let i = 0; i < 8; ) {
    if (groups[i] !== 0) {
      i += 1;
      continue;
    }
    let j = i;
    while (j < 8 && groups[j] === 0) j += 1;
    if (j - i > bestLen) {
      bestStart = i;
      bestLen = j - i;
    }
    i = j;
  }
  const hex = groups.map((g) => g.toString(16));
  if (bestLen < 2) return hex.join(':');
  const head = hex.slice(0, bestStart).join(':');
  const tail = hex.slice(bestStart + bestLen).join(':');
  return `${head}::${tail}`;
}

/** Full form: eight groups of four hex digits. */
export function expandIpv6(groups: Groups): string {
  return groups.map((g) => g.toString(16).padStart(4, '0')).join(':');
}

/** Parses "address/length". The length is required and must be 0 to 128. */
export function parsePrefix(text: string): Result<{ groups: Groups; length: number }> {
  if (typeof text !== 'string' || text.length > MAX_PREFIX_TEXT) return fail('Prefix is too long.');
  const slash = text.indexOf('/');
  if (slash < 0) return fail(`Prefix "${text}" needs a length, for example 2001:db8::/64.`);
  const addr = parseIpv6(text.slice(0, slash));
  if (!addr.ok) return addr;
  const lenText = text.slice(slash + 1);
  if (!/^\d{1,3}$/.test(lenText)) return fail(`Invalid prefix length "${lenText}".`);
  const length = Number(lenText);
  if (length > 128) return fail('Prefix length must be 0 to 128.');
  return ok({ groups: addr.value, length });
}

/** Keeps the first `length` bits and zeroes the rest. */
export function networkOf(groups: Groups, length: number): Groups {
  return groups.map((g, i) => {
    const bitsBefore = i * 16;
    if (length >= bitsBefore + 16) return g;
    if (length <= bitsBefore) return 0;
    const keep = length - bitsBefore;
    const mask = (0xffff << (16 - keep)) & 0xffff;
    return g & mask;
  }) as unknown as Groups;
}

/** True when the address lies inside network/length. */
export function inPrefix(address: Groups, network: Groups, length: number): boolean {
  const a = networkOf(address, length);
  const n = networkOf(network, length);
  return a.every((g, i) => g === n[i]);
}

/** Canonical "network/length" text, for example 2001:db8::/64. */
export function formatPrefix(groups: Groups, length: number): string {
  return `${formatIpv6(networkOf(groups, length))}/${length}`;
}

/** Parses 00:1a:2b:3c:4d:5e, 00-1A-2B-3C-4D-5E or 001a.2b3c.4d5e. */
export function parseMac(text: string): Result<number[]> {
  if (typeof text !== 'string' || text.length > 17) return fail('MAC address is too long or not text.');
  const colonOrDash = /^[0-9a-fA-F]{2}([:-][0-9a-fA-F]{2}){5}$/;
  const dotted = /^[0-9a-fA-F]{4}\.[0-9a-fA-F]{4}\.[0-9a-fA-F]{4}$/;
  let hex: string;
  if (colonOrDash.test(text)) hex = text.replace(/[:-]/g, '');
  else if (dotted.test(text)) hex = text.replace(/\./g, '');
  else return fail(`Invalid MAC address "${text}".`);
  const bytes: number[] = [];
  for (let i = 0; i < 12; i += 2) bytes.push(Number.parseInt(hex.slice(i, i + 2), 16));
  return ok(bytes);
}

/**
 * Interface identifier from a MAC (modified EUI-64): flip the universal/local
 * bit of the first byte and insert ff:fe in the middle.
 */
export function eui64Interface(mac: number[]): [number, number, number, number] {
  const b = [mac[0] ^ 0x02, mac[1], mac[2], 0xff, 0xfe, mac[3], mac[4], mac[5]];
  return [
    (b[0] << 8) | b[1],
    (b[2] << 8) | b[3],
    (b[4] << 8) | b[5],
    (b[6] << 8) | b[7],
  ];
}

/** Address from a /64 prefix and a MAC (the "eui-64" keyword). */
export function eui64Address(prefix: Groups, length: number, mac: number[]): Result<Groups> {
  if (length !== 64) return fail('eui-64 needs a /64 prefix.');
  const iid = eui64Interface(mac);
  return ok([prefix[0], prefix[1], prefix[2], prefix[3], iid[0], iid[1], iid[2], iid[3]] as unknown as Groups);
}

/** Link-local address fe80::/64 with the EUI-64 interface identifier of the MAC. */
export function linkLocalFromMac(mac: number[]): Groups {
  const iid = eui64Interface(mac);
  return [0xfe80, 0, 0, 0, iid[0], iid[1], iid[2], iid[3]];
}

export const isLinkLocal = (g: Groups): boolean => (g[0] & 0xffc0) === 0xfe80;
export const isMulticast = (g: Groups): boolean => (g[0] & 0xff00) === 0xff00;
export const isUnspecified = (g: Groups): boolean => g.every((x) => x === 0);
export const isLoopback = (g: Groups): boolean => g.slice(0, 7).every((x) => x === 0) && g[7] === 1;
