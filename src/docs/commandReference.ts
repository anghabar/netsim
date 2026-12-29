/**
 * Builds docs/command-reference.md from the command registry and the guided labs.
 * The console accepts a command when the executor or a feature registers it.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { featureCommands as diagnoseCommands } from '../features/diagnostics/feature.commands';
import { featureCommands as guidedLabCommands } from '../features/guided-labs/feature.commands';
import { featureCommands as ipv6Commands } from '../features/ipv6/feature.commands';
import { featureCommands as natCommands } from '../features/nat/feature.commands';
import { initializeCommandRegistry } from '../store/slices/cli/CommandExecutor';
import { globalCommandRegistry } from '../store/slices/cli/commands/base/CommandRegistry';
import type { ICommand } from '../store/slices/cli/commands/base/Command';

const ROOT = join(__dirname, '..', '..');
const LABS_DIR = join(ROOT, 'public', 'labs');

const MODE_ORDER = [
  'user-view',
  'system-view',
  'interface-view',
  'bridge-domain',
  'vlan-view',
  'pool-view',
  'bgp-view',
  'ospf-view',
  'any view',
] as const;

/** What a learner types, when the registry name is only an internal label. */
const TYPED_NAME: Record<string, string> = {
  'display-bgp': 'display bgp',
  'vxlan-vni': 'vxlan vni',
  route: 'route -n',
  'ospf process': 'ospf',
  'ios router ospf': 'router ospf',
  'ios ospf router-id': 'router-id',
  'ios ospf network': 'network',
  'ios no ospf network': 'no network',
  'ios vlan': 'vlan',
  'ios vlan name': 'name',
  'ios no vlan': 'no vlan',
  'ios trunk allowed vlan': 'switchport trunk allowed vlan',
  'ios trunk native vlan': 'switchport trunk native vlan',
  'ios access-list': 'access-list',
  'ios ip access-group': 'ip access-group',
  'ios show access-lists': 'show access-lists',
};

/**
 * Phrases that name the command in a lab hint.
 * When this map has an entry, only those phrases count.
 */
const LAB_NEEDLES: Record<string, readonly string[]> = {
  'system-view': ['system-view', 'configure terminal', 'conf t'],
  sysname: ['sysname', 'hostname'],
  return: ['return', 'quit', 'exit', 'then end'],
  shutdown: ['shutdown', 'no shutdown', 'undo shutdown'],
  'port link-type': ['port link-type', 'switchport mode'],
  'port default vlan': ['port default vlan', 'switchport access vlan'],
  'ios trunk allowed vlan': ['switchport trunk allowed vlan'],
  'port trunk pvid vlan': ['port trunk pvid vlan'],
  'ios trunk native vlan': ['switchport trunk native vlan'],
  ip: ['ip set'],
  'ip address': ['ip address'],
  'ip route': ['ip route '],
  'ip route-static': ['ip route-static'],
  'undo ip route-static': ['undo ip route-static', 'no ip route'],
  vlan: ['vlan batch'],
  'ios vlan': ['vlan '],
  network: [],
  'ios ospf network': ['network '],
  'bgp network': [],
  'ospf process': ['ospf '],
  'undo ospf network': ['undo ospf '],
  '?': ['help'],
  enable: [],
  route: [],
  name: [],
  preference: [],
  'router-id': ['router-id'],
  ping: ['ping '],
  'dhcp select': ['dhcp select relay'],
  'dhcp relay server-ip': ['dhcp relay server-ip'],
  'ip helper-address': ['ip helper-address'],
  interface: ['interface '],
  'ip nat interface': ['ip nat inside', 'ip nat outside'],
  'access-list': ['access-list 1'],
  'ios access-list': ['access-list 110'],
};

/** Commands the console accepts without changing the device or the network. */
const NO_EFFECT: Record<string, string> = {
  save: 'Prints that the configuration was saved. It does not keep a startup copy.',
  'reset saved-configuration': 'Prints a warning and changes nothing.',
  banner: 'Prints a confirmation. The banner is not stored.',
  motd: 'Prints a confirmation. The message is not stored.',
  'display lldp neighbor brief':
    'Prints the LLDP neighbour table. The table is not filled from the cables, so it stays empty.',
  'display-bgp': 'Prints BGP peers and the BGP routing table. Sessions stay Idle, and no BGP route is learned.',
  enable: 'Accepted on Cisco devices. The simulator has no privilege levels, so it changes nothing.',
  'copy running-config startup-config':
    'Prints a confirmation and raises a version counter. It does not keep a startup copy.',
  'display loopback-detect':
    'Prints loopback detection status. No console command turns loopback detection on, so the table stays empty.',
  'display qos': 'Prints QoS configuration. No console command sets QoS, so the table stays empty.',
};

export interface LabHints {
  id: string;
  text: string;
}

export function typedName(command: ICommand): string {
  return TYPED_NAME[command.name] ?? command.name;
}

export function modesOf(command: ICommand): string[] {
  if (command.name === 'vxlan-vni') return ['bridge-domain'];
  if (command.name === 'ipv6 enable') return ['interface-view'];
  if (command.name === 'ipv6 route' || command.name === 'ipv6 unicast-routing') return ['system-view'];
  if (!command.requiredView || command.requiredView.length === 0) return ['any view'];
  return [...command.requiredView];
}

function commandKey(command: ICommand): string {
  return `${command.vendor ?? 'all'}::${command.name}`;
}

export function loadRegisteredCommands(): ICommand[] {
  globalCommandRegistry.clear();
  initializeCommandRegistry();
  const seen = new Set(globalCommandRegistry.getAllCommands().map(commandKey));
  for (const command of [...guidedLabCommands, ...diagnoseCommands, ...ipv6Commands, ...natCommands]) {
    const key = commandKey(command);
    if (seen.has(key)) continue;
    globalCommandRegistry.register(command);
    seen.add(key);
  }
  return globalCommandRegistry.getAllCommands();
}

export function loadLabHints(labsDir: string = LABS_DIR): LabHints[] {
  return readdirSync(labsDir)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => {
      const raw = JSON.parse(readFileSync(join(labsDir, name), 'utf8')) as {
        id?: string;
        tasks?: Array<{ hints?: string[] }>;
      };
      const hints = (raw.tasks ?? []).flatMap((task) => task.hints ?? []);
      return { id: raw.id ?? name.replace(/\.json$/, ''), text: hints.join('\n') };
    });
}

function labFitsVendor(command: ICommand, text: string): boolean {
  const lower = text.toLowerCase();
  const cisco = /configure terminal|gigabitethernet|show ip |show vlan|switchport /.test(lower);
  const vrp = /system-view|ge0\/0|vlanif|display /.test(lower);
  if (command.vendor === 'cisco') return cisco;
  if (command.vendor === 'huawei') return vrp;
  if (command.vendor === 'mikrotik' || command.vendor === 'aruba' || command.vendor === 'yunshan') return false;
  return true;
}

function needlesOf(command: ICommand): string[] {
  if (command.name === 'network' && command.requiredView?.includes('bgp-view')) {
    return [...LAB_NEEDLES['bgp network']];
  }
  if (Object.prototype.hasOwnProperty.call(LAB_NEEDLES, command.name)) {
    return [...LAB_NEEDLES[command.name]];
  }
  const typed = typedName(command);
  if (Object.prototype.hasOwnProperty.call(LAB_NEEDLES, typed)) {
    return [...LAB_NEEDLES[typed]];
  }
  return [...new Set([typed, command.name, ...(command.aliases ?? [])].map((name) => name.trim()).filter(Boolean))];
}

function mentions(text: string, needle: string): boolean {
  const hay = text.toLowerCase();
  const n = needle.toLowerCase();
  if (n.length === 0) return false;
  let from = 0;
  while (from <= hay.length - n.length) {
    const at = hay.indexOf(n, from);
    if (at === -1) return false;
    const before = at === 0 ? ' ' : hay[at - 1];
    const after = at + n.length >= hay.length ? ' ' : hay[at + n.length];
    const boundary = (ch: string): boolean => !/[a-z0-9/?-]/.test(ch);
    if (boundary(before) && (n.endsWith(' ') || boundary(after))) return true;
    from = at + 1;
  }
  return false;
}

function mentionsNetworkStatement(text: string): boolean {
  return /\bnetwork\s+\d/.test(text.toLowerCase());
}

function mentionsOspfProcess(text: string): boolean {
  const stripped = text.toLowerCase().replace(/router ospf\s+\d/g, '');
  return /(?:^|[^a-z])ospf\s+\d/.test(stripped);
}

function mentionsVlanCreate(text: string, cisco: boolean): boolean {
  const lower = text.toLowerCase();
  if (cisco) return /\bvlan\s+\d/.test(lower);
  return /\bvlan batch\s+\d/.test(lower);
}

export function labsUsing(command: ICommand, labs: readonly LabHints[]): string[] {
  return labs
    .filter((lab) => {
      if (!labFitsVendor(command, lab.text)) return false;
      if (command.name === 'ios ospf network') return mentionsNetworkStatement(lab.text);
      if (command.name === 'ospf process') return mentionsOspfProcess(lab.text);
      if (command.name === 'vlan') return mentionsVlanCreate(lab.text, false);
      if (command.name === 'ios vlan') return mentionsVlanCreate(lab.text, true);
      if (command.name === 'router-id' && command.requiredView?.includes('bgp-view')) return false;
      const needles = needlesOf(command).filter((needle) => needle.length >= 3 || needle === '?');
      return needles.some((needle) => mentions(lab.text, needle));
    })
    .map((lab) => lab.id);
}

function lineFor(command: ICommand, labs: readonly LabHints[]): string {
  const typed = typedName(command);
  const effect = NO_EFFECT[command.name];
  const description =
    effect ??
    (command.name === 'ipv6 address'
      ? 'Configure an IPv6 address on a router interface or on a PC'
      : command.description);
  const vendor = command.vendor ? ` Vendor: ${command.vendor}.` : '';
  const used = labsUsing(command, labs);
  const labText = used.length > 0 ? ` Labs: ${used.join(', ')}.` : '';
  const aliasText =
    command.aliases && command.aliases.length > 0 ? ` Also: ${command.aliases.join(', ')}.` : '';
  return `- \`${typed}\` — ${description}${vendor}${aliasText}${labText}`;
}

function modeTitle(mode: string): string {
  if (mode === 'any view') return 'Any view';
  return mode;
}

export function buildCommandReference(
  commands: readonly ICommand[] = loadRegisteredCommands(),
  labs: readonly LabHints[] = loadLabHints(),
): string {
  const byMode = new Map<string, ICommand[]>();
  for (const mode of MODE_ORDER) byMode.set(mode, []);

  for (const command of commands) {
    for (const mode of modesOf(command)) {
      const bucket = byMode.get(mode) ?? [];
      bucket.push(command);
      byMode.set(mode, bucket);
    }
  }

  const lines: string[] = [
    '# Command reference',
    '',
    'This page lists every command the console accepts, grouped by the view it needs.',
    'Each line is one command, with the guided labs whose hints name it.',
    '',
    'The page is generated from the command registry. A test fails when this file is out of date.',
    'Regenerate it with `bash scripts/generate-command-reference.sh`.',
    '',
    'A command that the console accepts without changing the device or the network says so on its line.',
    'MikroTik and Aruba consoles accept only a few of these commands.',
    '',
  ];

  const modes = [...byMode.keys()].sort((a, b) => {
    const ia = MODE_ORDER.indexOf(a as (typeof MODE_ORDER)[number]);
    const ib = MODE_ORDER.indexOf(b as (typeof MODE_ORDER)[number]);
    const sa = ia === -1 ? MODE_ORDER.length : ia;
    const sb = ib === -1 ? MODE_ORDER.length : ib;
    return sa - sb || a.localeCompare(b);
  });

  for (const mode of modes) {
    const group = (byMode.get(mode) ?? [])
      .slice()
      .sort((a, b) => typedName(a).localeCompare(typedName(b)) || a.name.localeCompare(b.name));
    if (group.length === 0) continue;
    lines.push(`## ${modeTitle(mode)}`, '');
    for (const command of group) lines.push(lineFor(command, labs));
    lines.push('');
  }

  return `${lines.join('\n').trimEnd()}\n`;
}

export const COMMAND_REFERENCE_PATH = join(ROOT, 'docs', 'command-reference.md');
