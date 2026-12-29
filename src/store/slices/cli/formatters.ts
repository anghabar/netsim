/**
 * CLI Formatters - Functions for formatting CLI output for different vendors
 */

import { NetworkDevice, NetworkPort, CliView } from '../../../types/NetworkTypes';
import { CliVendorProfile, getVendorHelpLines } from '../../../utils/cliProfiles.js';
import { ipv6GlobalLines, ipv6InterfaceLines } from '../../../features/ipv6/domain/runningConfig';
import { natGlobalLines, natInterfaceLines } from '../../../features/nat/domain/natFormat';
import { aclLines, ospfLines, portFeatureLines, stpLines } from './configLines';
import { prefixToMask } from '../../../utils/ipv4';
import { portLineUp, untaggedVlanOf, vlanInterfaceUp } from '../../../utils/linkState';
import { isRecord } from '../../../utils/guards';
import { describeAddress } from './commands/ios/IosCommands';
import { vlanNameOf } from './vlanNames';

/**
 * Generate CLI prompt based on device state and view
 */
/** Prompts of a Cisco device in its modes (the simulator has no enable password, so user mode is privileged). */
const ciscoPrompt = (dev: NetworkDevice): string | undefined => {
  switch (dev.cliState.view) {
    case 'user-view': return `${dev.hostname}#`;
    case 'system-view': return `${dev.hostname}(config)#`;
    case 'interface-view': return `${dev.hostname}(config-if)#`;
    case 'pool-view': return `${dev.hostname}(config-dhcp)#`;
    case 'ospf-view':
    case 'bgp-view': return `${dev.hostname}(config-router)#`;
    case 'vlan-view': return `${dev.hostname}(config-vlan)#`;
    default: return undefined;
  }
};

export const getPrompt = (dev: NetworkDevice): string => {
  if (dev.vendor === 'Cisco') {
    const cisco = ciscoPrompt(dev);
    if (cisco) return cisco;
  }
  if (dev.cliState.view === 'user-view') return `<${dev.hostname}>`;
  if (dev.cliState.view === 'system-view') return `[${dev.hostname}]`;
  if (dev.cliState.view === 'interface-view') {
    const iface = dev.ports.find(p => p.id === dev.cliState.currentInterfaceId);
    const sub = (dev.subinterfaces ?? []).find(item => item.id === dev.cliState.currentInterfaceId);
    return `[${dev.hostname}-${iface?.name ?? sub?.id ?? 'Interface'}]`;
  }
  if (dev.cliState.view === 'pool-view') return `[${dev.hostname}-ip-pool-${dev.cliState.currentPoolName}]`;
  if (dev.cliState.view === 'ospf-view') return `[${dev.hostname}-router-ospf]`;
  if (dev.cliState.view === 'vlan-view') return `[${dev.hostname}-vlan]`;
  return `<${dev.hostname}>`;
};

/** Commands of a Cisco device written the way the command set knows them. */
const CISCO_SPELLINGS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^hostname\s+/i, 'sysname '],
  [/^end$/i, 'return'],
  [/^exit$/i, 'quit'],
  [/^switchport\s+mode\s+(access|trunk)$/i, 'port link-type $1'],
  [/^switchport\s+access\s+vlan\s+/i, 'port default vlan '],
  [/^spanning-tree\s+mode\s+rapid-pvst$/i, 'stp mode rstp'],
  [/^spanning-tree\s+mode\s+pvst$/i, 'stp mode stp'],
  [/^spanning-tree\s+mode\s+mst$/i, 'stp mode mstp'],
  [/^no\s+shutdown$/i, 'undo shutdown'],
];

/** Short words of the Cisco console, written in full before the lookups below. */
const CISCO_WORDS: Record<string, string> = { sh: 'show', conf: 'configure' };

/**
 * Normalize command input using vendor-specific aliases
 */
export const normalizeCommand = (cmd: string, profile: CliVendorProfile): string => {
  let trimmed = cmd.trim();
  if (!trimmed) return '';
  if (profile.id === 'cisco') {
    for (const [pattern, replacement] of CISCO_SPELLINGS) {
      if (pattern.test(trimmed)) return trimmed.replace(pattern, replacement);
    }
    const [first, ...rest] = trimmed.split(/\s+/);
    const full = CISCO_WORDS[first.toLowerCase()];
    if (full) trimmed = [full, ...rest].join(' ');
  }
  const lower = trimmed.toLowerCase();
  if (profile.aliases[lower]) {
    return profile.aliases[lower];
  }
  if (lower.startsWith('int range')) {
    const rest = trimmed.slice('int range'.length).trim();
    return rest ? `interface range ${rest}` : 'interface range';
  }
  if (lower.startsWith('int ')) {
    return `interface ${trimmed.slice(4)}`;
  }
  if (lower === 'int') {
    return 'interface';
  }
  return trimmed;
};

/**
 * Format help lines for a specific CLI view
 */
export const formatHelpLines = (profile: CliVendorProfile, view: CliView, title: string = view): string[] => {
  const lines = getVendorHelpLines(profile, view);
  return [`Suggested commands for ${title}:`, ...lines.map(cmd => `  ${cmd}`)];
};

/**
 * Format interface summary line
 */
export const formatInterfaceSummary = (port: NetworkPort): string => {
  const name = port.name;
  const status = port.status === 'up' ? 'UP' : 'DOWN';
  const protocol = port.status === 'up' ? 'UP' : 'DOWN';
  const vlan = untaggedVlanOf(port);
  return `${name.padEnd(18)} ${status.padEnd(8)} ${protocol.padEnd(8)} VLAN ${vlan}`;
};

// ============================================================
// Cisco-specific formatters
// ============================================================

/**
 * Format Cisco VLAN brief output
 */
export const formatCiscoVlanBrief = (dev: NetworkDevice): string[] => {
  const lines: string[] = [];
  lines.push('VLAN Name                             Status    Ports');
  const vlanSet = new Set<number>(dev.vlans);
  vlanSet.add(1);
  const portsByVlan = new Map<number, string[]>();
  dev.ports.forEach(port => {
    const vlanIds = port.config.mode === 'access' ? [port.config.vlan ?? 1] : (port.config.allowedVlans || []);
    vlanIds.forEach(vlan => {
      if (!portsByVlan.has(vlan)) portsByVlan.set(vlan, []);
      portsByVlan.get(vlan)!.push(port.name);
      vlanSet.add(vlan);
    });
  });
  const sortedVlans = Array.from(vlanSet).sort((a, b) => a - b);
  sortedVlans.forEach(vlan => {
    const name = vlan === 1 ? 'default' : vlanNameOf(dev, vlan);
    const status = 'active';
    const ports = portsByVlan.get(vlan)?.join(', ') ?? '';
    lines.push(`${String(vlan).padEnd(4)} ${name.padEnd(32)} ${status.padEnd(8)} ${ports}`);
  });
  return lines;
};

/** One row of the interface list: a physical port or a VLAN interface. */
interface BriefRow {
  name: string;
  ip?: string;
  prefix?: number;
  shut: boolean;
  up: boolean;
}

const briefRows = (dev: NetworkDevice, linkUp: (port: NetworkPort) => boolean): BriefRow[] => [
  ...dev.ports.map(port => ({
    name: port.name,
    ip: port.config.ipAddress,
    prefix: port.config.subnetMask,
    shut: port.config.enabled === false,
    up: linkUp(port),
  })),
  ...(dev.vlanifs ?? []).map(v => ({
    name: `${dev.vendor === 'Cisco' ? 'Vlan' : 'Vlanif'}${v.vlanId}`,
    ip: v.ipAddress,
    prefix: v.subnetMask,
    shut: v.enabled === false,
    up: v.enabled !== false && vlanInterfaceUp(dev, v.vlanId, linkUp),
  })),
  ...(dev.subinterfaces ?? []).map(sub => {
    const parent = dev.ports.find(port => port.id === sub.parentPortId);
    const parentUp = parent !== undefined && linkUp(parent);
    return {
      name: sub.id,
      ip: sub.ipAddress,
      prefix: sub.subnetMask,
      shut: sub.enabled === false,
      up: sub.enabled !== false && parentUp && sub.vlanId !== undefined,
    };
  }),
];

/**
 * Format Cisco IP interface brief output
 */
export const formatCiscoIpInterfaceBrief = (
  dev: NetworkDevice,
  linkUp: (port: NetworkPort) => boolean = port => portLineUp(port),
): string[] => {
  const lines = ['Interface              IP-Address      OK? Method Status                Protocol'];
  for (const row of briefRows(dev, linkUp)) {
    const status = row.shut ? 'administratively down' : row.up ? 'up' : 'down';
    const protocol = row.up ? 'up' : 'down';
    const method = row.ip ? 'manual' : 'unset';
    const ok = row.ip ? 'YES' : 'NO';
    lines.push(`${row.name.padEnd(22)} ${(row.ip ?? 'unassigned').padEnd(15)} ${ok.padEnd(3)} ${method.padEnd(6)} ${status.padEnd(21)} ${protocol}`);
  }
  return lines;
};

/** The same list in the columns of a VRP console. */
export const formatVrpIpInterfaceBrief = (dev: NetworkDevice, linkUp: (port: NetworkPort) => boolean): string[] => {
  const lines = [
    '*down: administratively down',
    'Interface              IP Address/Mask     Physical  Protocol',
  ];
  for (const row of briefRows(dev, linkUp)) {
    const address = row.ip ? `${row.ip}/${row.prefix ?? 24}` : 'unassigned';
    const physical = row.shut ? '*down' : row.up ? 'up' : 'down';
    lines.push(`${row.name.padEnd(22)} ${address.padEnd(19)} ${physical.padEnd(9)} ${row.up ? 'up' : 'down'}`);
  }
  return lines;
};

/**
 * Format Cisco IP route output
 */
export const formatCiscoIpRoute = (dev: NetworkDevice): string[] => {
  const lines: string[] = [];
  const defaultRoute = dev.routingTable?.find(r => r.mask === 0);
  if (defaultRoute) {
    lines.push(`Gateway of last resort is ${defaultRoute.nextHop}`);
  }
  lines.push('Codes: C - connected, S - static, O - OSPF');
  (dev.routingTable || []).forEach(route => {
    const dest = `${route.destination}/${route.mask}`.padEnd(18);
    if (route.proto === 'Direct') {
      lines.push(`C ${dest} is directly connected, ${route.interface}`);
      return;
    }
    const code = route.proto === 'OSPF' ? 'O' : route.proto === 'Static' ? 'S' : 'B';
    const via = route.proto === 'OSPF' ? `, ${route.interface}` : '';
    lines.push(`${code} ${dest} [${route.pre}/${route.cost}] via ${route.nextHop}${via}`);
  });
  if (!dev.routingTable?.length) {
    lines.push('No routing entries.');
  }
  return lines;
};

/** OSPF as the Cisco running configuration writes it. */
const ciscoOspfLines = (dev: NetworkDevice): string[] => {
  if (!dev.ospfEnabled) return [];
  const lines = ['router ospf 1'];
  if (dev.routerId) lines.push(` router-id ${dev.routerId}`);
  for (const entry of dev.ospfLsdb ?? []) {
    if (isRecord(entry) && entry.type === 'network' && typeof entry.network === 'string' && typeof entry.wildcard === 'string') {
      lines.push(` network ${entry.network} ${entry.wildcard} area ${String(entry.area ?? 0)}`);
    }
  }
  return lines;
};

/** Extended access lists as the Cisco running configuration writes them, one list after another. */
const ciscoAccessLines = (dev: NetworkDevice): string[] => {
  const templates = (dev.aclRules ?? []).filter(rule => !rule.interfaceId);
  const numbers = [...new Set(templates.map(rule => /^acl-(\d+)$/.exec(rule.name ?? '')?.[1]))]
    .filter((number): number is string => number !== undefined)
    .map(Number)
    .sort((a, b) => a - b);
  return numbers.flatMap(number =>
    templates
      .filter(rule => rule.name === `acl-${number}`)
      .map(rule => {
        const proto = rule.protocol === 'any' ? 'ip' : rule.protocol;
        const eq = rule.dstPort !== undefined ? ` eq ${rule.dstPort}` : '';
        return `access-list ${number} ${rule.action} ${proto} ${describeAddress(rule.srcCidr)} ${describeAddress(rule.dstCidr)}${eq}`;
      }),
  );
};

/** The access groups applied to one port, as interface lines. */
const ciscoAccessGroupLines = (dev: NetworkDevice, portId: string): string[] => {
  const lines: string[] = [];
  for (const rule of dev.aclRules ?? []) {
    const number = /^acl-(\d+)$/.exec(rule.name ?? '')?.[1];
    if (rule.interfaceId !== portId || number === undefined) continue;
    const line = ` ip access-group ${number} ${rule.direction ?? 'in'}`;
    if (!lines.includes(line)) lines.push(line);
  }
  return lines;
};

/**
 * Format Cisco running-config output
 */
export const formatCiscoRunningConfig = (dev: NetworkDevice): string[] => {
  const lines: string[] = [];
  const mask = (prefix?: number) => prefixToMask(prefix ?? 24);
  lines.push('Building configuration...');
  lines.push('Current configuration:');
  lines.push(`hostname ${dev.hostname}`);
  for (const vlan of dev.vlans.filter((v) => v !== 1)) {
    lines.push(`vlan ${vlan}`);
    const name = dev.vlanNames?.find((entry) => entry.id === vlan)?.name;
    if (name !== undefined) lines.push(` name ${name}`);
  }
  lines.push(...stpLines(dev));
  dev.ports.forEach(port => {
    lines.push('');
    lines.push(`interface ${port.name}`);
    if (port.config.description) lines.push(` description ${port.config.description}`);
    lines.push(port.config.enabled === false ? ' shutdown' : ' no shutdown');
    if (port.config.mode === 'access') {
      // A port with an address is a routed port, not a switch port.
      if (!port.config.ipAddress) {
        lines.push(' switchport mode access');
        if (port.config.vlan) lines.push(` switchport access vlan ${port.config.vlan}`);
      }
    } else if (port.config.mode === 'trunk') {
      lines.push(' switchport mode trunk');
      if (port.config.allowedVlans?.length) lines.push(` switchport trunk allowed vlan ${port.config.allowedVlans.join(' ')}`);
      if ((port.config.nativeVlan ?? 1) !== 1) lines.push(` switchport trunk native vlan ${port.config.nativeVlan}`);
    }
    if (port.config.ipAddress) lines.push(` ip address ${port.config.ipAddress} ${mask(port.config.subnetMask)}`);
    for (const helper of port.config.helperAddresses ?? []) lines.push(` ip helper-address ${helper}`);
    lines.push(...ciscoAccessGroupLines(dev, port.id));
    lines.push(...portFeatureLines(port));
    lines.push(...ipv6InterfaceLines(port));
    lines.push(...natInterfaceLines(dev.ipNat, port.id));
  });
  for (const vlanif of dev.vlanifs ?? []) {
    lines.push('');
    lines.push(`interface Vlan${vlanif.vlanId}`);
    if (vlanif.description) lines.push(` description ${vlanif.description}`);
    if (vlanif.ipAddress) lines.push(` ip address ${vlanif.ipAddress} ${mask(vlanif.subnetMask)}`);
    for (const helper of vlanif.helperAddresses ?? []) lines.push(` ip helper-address ${helper}`);
    lines.push(vlanif.enabled === false ? ' shutdown' : ' no shutdown');
  }
  for (const sub of dev.subinterfaces ?? []) {
    lines.push('');
    lines.push(`interface ${sub.id}`);
    if (sub.description) lines.push(` description ${sub.description}`);
    if (sub.vlanId !== undefined) lines.push(` encapsulation dot1Q ${sub.vlanId}`);
    if (sub.ipAddress) lines.push(` ip address ${sub.ipAddress} ${mask(sub.subnetMask)}`);
    for (const helper of sub.helperAddresses ?? []) lines.push(` ip helper-address ${helper}`);
    lines.push(sub.enabled === false ? ' shutdown' : ' no shutdown');
  }
  const rest: string[] = [];
  for (const r of (dev.routingTable ?? []).filter((r) => r.proto === 'Static')) {
    rest.push(`ip route ${r.destination} ${mask(r.mask)} ${r.nextHop}${r.pre !== undefined && r.pre !== 1 ? ` ${r.pre}` : ''}`);
  }
  if (dev.defaultGateway && dev.type !== 'PC') rest.push(`ip default-gateway ${dev.defaultGateway}`);
  rest.push(...ciscoOspfLines(dev), ...ciscoAccessLines(dev));
  if (rest.length) lines.push('', ...rest);
  lines.push(...ipv6GlobalLines(dev));

  const natLines = natGlobalLines(dev);
  if (natLines.length) {
    lines.push('');
    lines.push(...natLines);
  }

  if (dev.netconfEnabled) {
    lines.push('');
    lines.push('netconf-yang');
  }

  return lines;
};

/**
 * Format Cisco interface status lines
 */
export const formatCiscoInterfaceStatusLines = (dev: NetworkDevice, filter?: string): string[] => {
  const normalized = filter?.trim().toLowerCase();
  const ports = dev.ports.filter(p => {
    if (!normalized) return true;
    return p.name.toLowerCase().includes(normalized);
  });
  if (!ports.length) {
    return ['No matching interfaces found.'];
  }
  return ports.map(p => {
    const status = p.status === 'up' && p.config.enabled !== false ? 'up' : 'down';
    const vlan = String(untaggedVlanOf(p));
    const duplex = 'Full';
    const speed = p.speed ? `${p.speed}Mbps` : 'Auto';
    const type = p.type === 'SFP' ? 'SFP' : 'GE';
    return `${p.name.padEnd(12)} ${status.padEnd(7)} ${vlan.padEnd(5)} ${duplex.padEnd(6)} ${speed.padEnd(8)} ${type}`;
  });
};

/**
 * Format Cisco QoS history output
 */
export const formatCiscoQosHistory = (dev: NetworkDevice): string[] => {
  const history = dev.qosHistory || [];
  if (!history.length) return ['No QoS history recorded.'];
  const lines: string[] = [];
  lines.push('Timestamp           Port       Details');
  history.slice(0, 10).forEach(entry => {
    const ts = new Date(entry.timestamp).toISOString().split('T')[1].split('.')[0];
    const portLabel = (entry.portName || 'unknown').padEnd(10);
    const noteLabel = entry.note || '';
    lines.push(`${ts.padEnd(19)} ${portLabel} ${noteLabel}`);
  });
  return lines;
};

/**
 * Format a generic running configuration for export
 */
export const formatRunningConfig = (dev: NetworkDevice): string[] => {
  // The export holds the same lines the console shows.
  if (dev.vendor === 'Cisco') return formatCiscoRunningConfig(dev);
  return formatHuaweiConfig(dev);
};

// ============================================================
// Huawei-specific formatters
// ============================================================

/** The Huawei (VRP) configuration, without DHCP and the closing `return`. */
export const formatHuaweiConfig = (dev: NetworkDevice): string[] => {
  const address = (ip: string, prefix?: number): string => ` ip address ${ip} ${prefixToMask(prefix ?? 24)}`;
  const out = ['#', `sysname ${dev.hostname}`];
  const vlans = dev.vlans.filter((v) => v !== 1);
  if (vlans.length) out.push('#', `vlan batch ${vlans.join(' ')}`);
  const stp = stpLines(dev);
  if (stp.length) out.push('#', ...stp);
  for (const trunk of dev.ethTrunks ?? []) {
    out.push('#', `interface Eth-Trunk${trunk.id}`);
    if (trunk.description) out.push(` description ${trunk.description}`);
    if (trunk.enabled === false) out.push(' shutdown');
  }
  for (const vlanif of dev.vlanifs ?? []) {
    out.push('#', `interface ${vlanif.id}`);
    if (vlanif.description) out.push(` description ${vlanif.description}`);
    if (vlanif.ipAddress) out.push(address(vlanif.ipAddress, vlanif.subnetMask));
    if (vlanif.dhcpSelect === 'relay') {
      out.push(' dhcp select relay');
      for (const server of vlanif.relayServers ?? []) out.push(` dhcp relay server-ip ${server}`);
    }
    for (const group of vlanif.vrrp ?? []) {
      const vrid = ` vrrp vrid ${group.id}`;
      if (group.virtualIp) out.push(`${vrid} virtual-ip ${group.virtualIp}`);
      if (group.priority !== 100) out.push(`${vrid} priority ${group.priority}`);
      if (group.preemptMode === false) out.push(`${vrid} preempt-mode disable`);
      else if (group.preemptDelay) out.push(`${vrid} preempt-mode timer delay ${group.preemptDelay}`);
      if (group.advertiseInterval && group.advertiseInterval !== 1) out.push(`${vrid} timer advertise ${group.advertiseInterval}`);
    }
    if (vlanif.enabled === false) out.push(' shutdown');
  }
  for (const sub of dev.subinterfaces ?? []) {
    out.push('#', `interface ${sub.id}`);
    if (sub.description) out.push(` description ${sub.description}`);
    if (sub.vlanId !== undefined) out.push(` dot1q termination vid ${sub.vlanId}`);
    if (sub.ipAddress) out.push(address(sub.ipAddress, sub.subnetMask));
    if (sub.dhcpSelect === 'relay') {
      out.push(' dhcp select relay');
      for (const server of sub.relayServers ?? []) out.push(` dhcp relay server-ip ${server}`);
    }
    if (sub.enabled === false) out.push(' shutdown');
  }
  for (const port of dev.ports) {
    const { mode, vlan, nativeVlan, allowedVlans, ipAddress, subnetMask, enabled, description } = port.config;
    const body: string[] = [];
    if (description) body.push(` description ${description}`);
    if (mode === 'trunk' || mode === 'hybrid') {
      body.push(` port link-type ${mode}`);
      if (allowedVlans?.length) body.push(` port trunk allow-pass vlan ${allowedVlans.join(' ')}`);
      const pvid = mode === 'hybrid' ? (nativeVlan ?? vlan ?? 1) : (nativeVlan ?? 1);
      if (pvid !== 1) body.push(mode === 'hybrid' ? ` port hybrid pvid vlan ${pvid}` : ` port trunk pvid vlan ${pvid}`);
    } else if (mode === 'access' && (vlan ?? 1) !== 1) {
      body.push(' port link-type access', ` port default vlan ${vlan}`);
    }
    if (ipAddress) body.push(address(ipAddress, subnetMask));
    if (port.config.dhcpSelect === 'relay') {
      body.push(' dhcp select relay');
      for (const server of port.config.relayServers ?? []) body.push(` dhcp relay server-ip ${server}`);
    }
    body.push(...portFeatureLines(port), ...ipv6InterfaceLines(port), ...natInterfaceLines(dev.ipNat, port.id));
    if (enabled === false) body.push(' shutdown');
    if (body.length) out.push('#', `interface ${port.name}`, ...body);
  }
  const rest: string[] = [];
  for (const r of (dev.routingTable ?? []).filter((r) => r.proto === 'Static')) {
    const preference = r.pre !== undefined && r.pre !== 60 ? ` preference ${r.pre}` : '';
    rest.push(`ip route-static ${r.destination} ${prefixToMask(r.mask)} ${r.nextHop}${preference}`);
  }
  rest.push(...ospfLines(dev), ...aclLines(dev), ...ipv6GlobalLines(dev), ...natGlobalLines(dev));
  if (dev.netconfEnabled) rest.push('snetconf server enable');
  if (rest.length) out.push('#', ...rest);
  return out;
};


// ============================================================
// STP formatters
// ============================================================

/**
 * Format STP flags for a port
 */
export const formatStpFlags = (port: NetworkPort): string => {
  const flags: string[] = [];
  if (port.config.portFast) flags.push('PortFast');
  if (port.bpduGuarded) flags.push('BPDU-Guard');
  if (port.loopGuarded) flags.push('Loop-Guard');
  if (port.bpduFiltered) flags.push('BPDU-Filter');
  return flags.length ? flags.join(', ') : 'Normal';
};

/**
 * Format STP counters for a port
 */
export const formatStpCounters = (port: NetworkPort): string => {
  const counters: string[] = [];
  if (port.bpduGuardHits) counters.push(`BPDU Guard Hits ${port.bpduGuardHits}`);
  if (port.loopGuardHits) counters.push(`Loop Guard Hits ${port.loopGuardHits}`);
  if (port.loopDetected) counters.push('Loop detected');
  return counters.length ? counters.join(' | ') : 'None';
};

// ============================================================
// Utility functions
// ============================================================

/**
 * Expand port range notation (e.g., GE0/0/1-5) to array of ports
 */
export const expandPortRange = (dev: NetworkDevice, rangePart: string): NetworkPort[] => {
  if (!rangePart) return dev.ports;
  const normalized = rangePart.replace(/\s+/g, '');
  if (!normalized) return dev.ports;
  const rangePieces = normalized.split('-').map(piece => piece.trim()).filter(Boolean);
  if (rangePieces.length === 2) {
    const [startPart, endPart] = rangePieces;
    const startPort = dev.ports.find(p => p.name === startPart);
    const inferredEndName =
      startPort?.name.includes('/') ? `${startPort.name.split('/').slice(0, -1).join('/')}/${endPart}` : endPart;
    const endPort = dev.ports.find(p => p.name === inferredEndName) || dev.ports.find(p => p.name.endsWith(endPart));
    if (startPort && endPort) {
      const startIndex = dev.ports.indexOf(startPort);
      const endIndex = dev.ports.indexOf(endPort);
      const [from, to] = startIndex <= endIndex ? [startIndex, endIndex] : [endIndex, startIndex];
      return dev.ports.slice(from, to + 1);
    }
  }
  const tokens = normalized.split(/[,\s]+/).filter(Boolean);
  const matches: NetworkPort[] = [];
  tokens.forEach(token => {
    const match = dev.ports.find(p => p.name === token || p.name.toLowerCase().endsWith(token.toLowerCase()));
    if (match) matches.push(match);
  });
  return matches.length ? matches : dev.ports;
};

/**
 * Get device IP address (first available)
 */
export const getDeviceIp = (dev?: NetworkDevice): string =>
  dev?.ports.find(p => p.config.ipAddress)?.config.ipAddress || dev?.vlanifs?.[0]?.ipAddress || dev?.subinterfaces?.find(s => s.ipAddress)?.ipAddress || '0.0.0.0';

/**
 * Parse DSCP value from command arguments
 */
export const getDscpFromArgs = (args: string[]): number | undefined => {
  const idx = args.findIndex((arg, index) => index > 0 && arg.toLowerCase() === 'dscp');
  if (idx !== -1 && args[idx + 1]) {
    const parsed = Number.parseInt(args[idx + 1], 10);
    if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 63) return parsed;
  }
  return undefined;
};
