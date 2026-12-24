import { NAT_LIMITS, aclPermits, poolRange, type IpNatState, type NatTranslation } from './natModel';

/**
 * Translation decisions for one router. Pure: every call returns a new state
 * and never mutates its input, so a reachability check can work on a copy.
 */

export type NatRefusal = 'no-match' | 'pool-missing' | 'pool-exhausted' | 'no-outside-address' | 'table-full';

export type NatOutcome =
  | { ok: true; state: IpNatState; translation: NatTranslation }
  | { ok: false; reason: NatRefusal };

const FIRST_PAT_PORT = 1024;

const portsUsedBy = (state: IpNatState, outside: string): number =>
  state.translations.filter((t) => t.outside === outside).length;

const pickPoolAddress = (state: IpNatState, poolName: string): string | 'missing' | 'exhausted' => {
  const pool = state.pools.find((p) => p.name === poolName);
  if (!pool) return 'missing';
  const range = poolRange(pool);
  if (!range) return 'exhausted';
  const taken = new Set(state.translations.filter((t) => t.kind === 'dynamic').map((t) => t.outside));
  const free = range.find((address) => !taken.has(address));
  return free ?? 'exhausted';
};

/**
 * Chooses the outside address for an inside host the first time it leaves the
 * network, and returns the translation. A host that already has a dynamic
 * entry keeps it. Static entries win over dynamic rules.
 *
 * `interfaceAddress` returns the address of an outside interface (by name), or
 * undefined when that interface has no address.
 */
export function translateOutbound(
  state: IpNatState,
  insideIp: string,
  interfaceAddress: (name: string) => string | undefined,
): NatOutcome {
  const fixed = state.statics.find((s) => s.inside === insideIp);
  if (fixed) {
    return { ok: true, state, translation: { kind: 'static', inside: insideIp, outside: fixed.outside } };
  }

  const existing = state.translations.find((t) => t.kind === 'dynamic' && t.inside === insideIp);
  if (existing) return { ok: true, state, translation: existing };

  for (const rule of state.dynamics) {
    if (!aclPermits(state.acl, rule.acl, insideIp)) continue;
    if (state.translations.length >= NAT_LIMITS.translations) return { ok: false, reason: 'table-full' };

    if (rule.iface !== undefined) {
      const outside = interfaceAddress(rule.iface);
      if (outside === undefined) return { ok: false, reason: 'no-outside-address' };
      const translation: NatTranslation = {
        kind: 'dynamic',
        inside: insideIp,
        outside,
        port: FIRST_PAT_PORT + portsUsedBy(state, outside),
      };
      return { ok: true, state: { ...state, translations: [...state.translations, translation] }, translation };
    }

    if (rule.pool === undefined) continue;
    if (rule.overload) {
      const pool = state.pools.find((p) => p.name === rule.pool);
      const range = pool ? poolRange(pool) : null;
      if (!pool) return { ok: false, reason: 'pool-missing' };
      if (!range) return { ok: false, reason: 'pool-exhausted' };
      const outside = range[0];
      const translation: NatTranslation = {
        kind: 'dynamic',
        inside: insideIp,
        outside,
        port: FIRST_PAT_PORT + portsUsedBy(state, outside),
      };
      return { ok: true, state: { ...state, translations: [...state.translations, translation] }, translation };
    }

    const picked = pickPoolAddress(state, rule.pool);
    if (picked === 'missing') return { ok: false, reason: 'pool-missing' };
    if (picked === 'exhausted') return { ok: false, reason: 'pool-exhausted' };
    const translation: NatTranslation = { kind: 'dynamic', inside: insideIp, outside: picked };
    return { ok: true, state: { ...state, translations: [...state.translations, translation] }, translation };
  }
  return { ok: false, reason: 'no-match' };
}

/**
 * Finds the inside host behind an outside address. `origin` breaks the tie
 * when several PAT entries share one outside address.
 */
export function translateInbound(
  state: IpNatState,
  outsideIp: string,
  origin?: string,
): NatTranslation | undefined {
  const fixed = state.statics.find((s) => s.outside === outsideIp);
  if (fixed) return { kind: 'static', inside: fixed.inside, outside: outsideIp };
  const candidates = state.translations.filter((t) => t.kind === 'dynamic' && t.outside === outsideIp);
  if (candidates.length === 0) return undefined;
  return candidates.find((t) => t.inside === origin) ?? candidates[0];
}
