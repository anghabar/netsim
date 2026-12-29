/**
 * Configuration lines that both vendor views print. Every line is written in
 * the form the console accepts, so what is shown can be typed again.
 */

import type { NetworkDevice, NetworkPort } from '../../../types/NetworkTypes';
import { isRecord } from '../../../utils/guards';

/** `port-security` lines of one interface, without indentation rules of their own. */
const portSecurityLines = (port: NetworkPort): string[] => {
  const security = port.config.portSecurity;
  if (!security?.enabled) return [];
  const lines = [' port-security enable'];
  if (security.maxMacs !== undefined && security.maxMacs !== 1) lines.push(` port-security max-mac-num ${security.maxMacs}`);
  if (security.sticky) lines.push(' port-security mac-address sticky');
  return lines;
};

/** Spanning tree edge settings, port security and Eth-Trunk membership of one interface. */
export const portFeatureLines = (port: NetworkPort): string[] => {
  const lines: string[] = [];
  if (port.config.portFast) lines.push(' portfast enable');
  if (port.config.bpduGuard) lines.push(' bpdu guard enable');
  lines.push(...portSecurityLines(port));
  const trunk = port.ethTrunkId ?? port.config.ethTrunkId;
  if (trunk) lines.push(` eth-trunk ${trunk}`);
  return lines;
};

export const stpLines = (device: NetworkDevice): string[] => {
  const lines: string[] = [];
  const priority = device.stpPriority;
  if (device.vendor === 'Cisco') {
    if (device.stpEnabled) lines.push('stp enable');
    if (priority !== undefined && priority !== 32768) lines.push(`spanning-tree vlan 1 priority ${priority}`);
    return lines;
  }
  if (device.stpMode) lines.push(`stp mode ${device.stpMode}`);
  if (device.stpEnabled) lines.push('stp enable');
  if (priority === 0) lines.push('stp root primary');
  else if (priority === 4096) lines.push('stp root secondary');
  else if (priority !== undefined && priority !== 32768) lines.push(`stp priority ${priority}`);
  return lines;
};

export const ospfLines = (device: NetworkDevice): string[] => {
  const lines: string[] = [];
  if (device.routerId) lines.push(`ospf 1 router-id ${device.routerId}`);
  for (const entry of device.ospfLsdb ?? []) {
    if (isRecord(entry) && entry.type === 'network' && typeof entry.network === 'string' && typeof entry.wildcard === 'string') {
      lines.push(`ospf 1 area ${String(entry.area ?? 0)} network ${entry.network} ${entry.wildcard}`);
    }
  }
  if (device.ospfEnabled && lines.length === 0) lines.push('ospf 1');
  return lines;
};

export const aclLines = (device: NetworkDevice): string[] =>
  (device.aclRules ?? []).map((rule) => {
    const port = device.ports.find((p) => p.id === rule.interfaceId);
    const words = ['acl rule add', rule.name ?? rule.id, rule.action, port?.name ?? rule.interfaceId ?? '', rule.direction ?? 'in'];
    if (rule.srcCidr) words.push(`src=${rule.srcCidr}`);
    if (rule.dstCidr) words.push(`dst=${rule.dstCidr}`);
    if (rule.protocol && rule.protocol !== 'any') words.push(`protocol=${rule.protocol}`);
    if (rule.srcPort !== undefined) words.push(`srcport=${rule.srcPort}`);
    if (rule.dstPort !== undefined) words.push(`dstport=${rule.dstPort}`);
    return words.join(' ');
  });
