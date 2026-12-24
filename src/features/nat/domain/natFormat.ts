import { formatIpv4, prefixToMask } from '../../../utils/ipv4';
import type { NetworkDevice } from '../../../types/NetworkTypes';
import { hasNatConfig, type IpNatState, type NatTranslation } from './natModel';

/**
 * Text of the NAT show commands and of the NAT lines in running-config.
 * Column layout follows IOS; the traffic counters are not shown because the
 * simulator does not count packets through a router yet.
 */

const portName = (device: NetworkDevice, id: string): string =>
  device.ports.find((p) => p.id === id)?.name ?? id;

const endpoint = (t: NatTranslation): string => (t.port === undefined ? t.outside : `${t.outside}:${t.port}`);

export function formatNatTranslations(state: IpNatState | undefined): string[] {
  const lines = [
    'Pro Inside global         Inside local       Outside local      Outside global',
  ];
  const rows: NatTranslation[] = [...(state?.statics ?? []).map((s) => ({
    kind: 'static' as const,
    inside: s.inside,
    outside: s.outside,
  })), ...(state?.translations ?? [])];
  for (const t of rows) {
    lines.push(`--- ${endpoint(t).padEnd(22)} ${t.inside.padEnd(18)} ${'---'.padEnd(18)} ---`);
  }
  return lines;
}

export function formatNatStatistics(device: NetworkDevice): string[] {
  const state = device.ipNat;
  const statics = state?.statics.length ?? 0;
  const dynamics = state?.translations.filter((t) => t.kind === 'dynamic').length ?? 0;
  const extended = state?.translations.filter((t) => t.port !== undefined).length ?? 0;
  const lines = [
    `Total active translations: ${statics + dynamics} (${statics} static, ${dynamics} dynamic; ${extended} extended)`,
    'Outside interfaces:',
  ];
  for (const id of state?.outsideIfaces ?? []) lines.push(`  ${portName(device, id)}`);
  lines.push('Inside interfaces:');
  for (const id of state?.insideIfaces ?? []) lines.push(`  ${portName(device, id)}`);
  return lines;
}

/** NAT lines of one interface block in running-config (empty when the interface has none). */
export function natInterfaceLines(state: IpNatState | undefined, portId: string): string[] {
  if (!state) return [];
  const lines: string[] = [];
  if (state.insideIfaces.includes(portId)) lines.push(' ip nat inside');
  if (state.outsideIfaces.includes(portId)) lines.push(' ip nat outside');
  return lines;
}

/** NAT lines that sit outside the interface blocks (pools, rules, access lists). */
export function natGlobalLines(device: NetworkDevice): string[] {
  const state = device.ipNat;
  if (!hasNatConfig(state) || !state) return [];
  const lines: string[] = [];
  for (const pool of state.pools) {
    const mask = prefixToMask(pool.prefix);
    lines.push(`ip nat pool ${pool.name} ${pool.first} ${pool.last} netmask ${mask ?? formatIpv4(0)}`);
  }
  for (const s of state.statics) lines.push(`ip nat inside source static ${s.inside} ${s.outside}`);
  for (const rule of state.dynamics) {
    if (rule.pool !== undefined) {
      lines.push(`ip nat inside source list ${rule.acl} pool ${rule.pool}${rule.overload ? ' overload' : ''}`);
    } else {
      lines.push(`ip nat inside source list ${rule.acl} interface ${portName(device, rule.iface ?? '')} overload`);
    }
  }
  for (const line of state.acl) {
    const target = line.wildcard === '0.0.0.0' ? `host ${line.address}` : `${line.address} ${line.wildcard}`;
    lines.push(`access-list ${line.list} ${line.action} ${target}`);
  }
  return lines;
}
