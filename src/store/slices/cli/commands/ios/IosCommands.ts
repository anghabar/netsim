/**
 * IOS-style commands for the Cisco console profile. Every command here is
 * registered for the Cisco profile only (vendor 'cisco'), so the Huawei-style
 * commands keep their meaning.
 *
 *   router ospf <id>                       enters OSPF router view
 *     router-id <ip>                       (router view)
 *     network <ip> <wildcard> area <id>    (router view)
 *     no network <ip> <wildcard> area <id> (router view)
 *   vlan <id>                              enters VLAN view
 *     name <text>                          (VLAN view; the name is stored with the VLAN)
 *   no vlan <id>                           deletes a VLAN
 *   access-list <100-199> permit|deny ...  extended entry (protocol, source, destination, eq)
 *   ip access-group <100-199> in|out       (interface view, physical ports)
 *   switchport trunk allowed vlan [add|remove] <list>
 *   switchport trunk native vlan <id>
 *   show access-lists
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import type { AclRule, NetworkDevice } from '../../../../../types/NetworkTypes.js';
import { validateVlanId } from '../../validators/index.js';
import { parseVlanList } from '../interface/PortTrunkAllowVlanCommand.js';
import { setVlanName } from '../../vlanNames.js';
import { removeOspfNetwork } from '../../ospfStatements.js';

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const EXTENDED_ACL = /^(1[0-9]{2})$/;
const WELL_KNOWN_PORTS: Record<string, number> = {
  ftp: 21,
  ssh: 22,
  telnet: 23,
  smtp: 25,
  domain: 53,
  www: 80,
  http: 80,
  https: 443,
};

type Parsed<T> = { ok: true; value: T; next: number } | { ok: false; error: string };

const ipToInt = (text: string): number | null => {
  const match = IPV4.exec(text);
  if (!match) return null;
  const parts = match.slice(1).map(Number);
  if (parts.some((part) => part > 255)) return null;
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
};

const intToIp = (value: number): string => [24, 16, 8, 0].map((shift) => (value >>> shift) & 255).join('.');

/** Wildcard mask to prefix length; null when the wildcard has gaps. */
const wildcardToPrefix = (wildcard: number): number | null => {
  const bits = ((~wildcard) >>> 0).toString(2).padStart(32, '0');
  if (!/^1*0*$/.test(bits)) return null;
  return bits.split('0')[0].length;
};

/** Reads `any`, `host <ip>` or `<ip> <wildcard>` at a position; returns the CIDR (undefined for any). */
const readAddress = (words: string[], at: number): Parsed<string | undefined> => {
  const word = (words[at] ?? '').toLowerCase();
  if (word === '') return { ok: false, error: 'Error: incomplete access list entry.' };
  if (word === 'any') return { ok: true, value: undefined, next: at + 1 };
  if (word === 'host') {
    const ip = ipToInt(words[at + 1] ?? '');
    if (ip === null) return { ok: false, error: 'Error: host needs an IPv4 address.' };
    return { ok: true, value: `${intToIp(ip)}/32`, next: at + 2 };
  }
  const ip = ipToInt(word);
  const wildcard = ipToInt(words[at + 1] ?? '');
  if (ip === null || wildcard === null) {
    return { ok: false, error: 'Error: expected any, host <ip> or <ip> <wildcard>.' };
  }
  const prefix = wildcardToPrefix(wildcard);
  if (prefix === null) return { ok: false, error: 'Error: only contiguous wildcard masks are supported.' };
  return { ok: true, value: `${intToIp((ip & ~wildcard) >>> 0)}/${prefix}`, next: at + 2 };
};

interface AccessEntry {
  action: 'permit' | 'deny';
  protocol: string;
  srcCidr?: string;
  dstCidr?: string;
  dstPort?: number;
}

/** Parses the words after the list number: permit|deny proto src dst [eq port]. */
export const parseAccessEntry = (words: string[]): Parsed<AccessEntry> => {
  const action = (words[0] ?? '').toLowerCase();
  if (action !== 'permit' && action !== 'deny') return { ok: false, error: 'Error: the entry must start with permit or deny.' };
  const proto = (words[1] ?? '').toLowerCase();
  if (!['ip', 'tcp', 'udp', 'icmp'].includes(proto)) return { ok: false, error: 'Error: protocol must be ip, tcp, udp or icmp.' };
  const src = readAddress(words, 2);
  if (!src.ok) return src;
  const dst = readAddress(words, src.next);
  if (!dst.ok) return dst;
  const entry: AccessEntry = { action, protocol: proto === 'ip' ? 'any' : proto, srcCidr: src.value, dstCidr: dst.value };
  if (dst.next === words.length) return { ok: true, value: entry, next: dst.next };
  if ((words[dst.next] ?? '').toLowerCase() !== 'eq' || words.length !== dst.next + 2) {
    return { ok: false, error: 'Error: the only option after the addresses is eq <port>.' };
  }
  if (proto !== 'tcp' && proto !== 'udp') return { ok: false, error: 'Error: eq needs tcp or udp.' };
  const port = words[dst.next + 1].toLowerCase();
  const number = /^\d+$/.test(port) ? Number(port) : WELL_KNOWN_PORTS[port];
  if (number === undefined || number < 1 || number > 65535) return { ok: false, error: 'Error: unknown port.' };
  entry.dstPort = number;
  return { ok: true, value: entry, next: words.length };
};

const aclName = (list: number): string => `acl-${list}`;

/** A list entry kept as a template (no port) or a copy bound to a port and direction. */
const templatesOf = (device: NetworkDevice, list: number): AclRule[] =>
  (device.aclRules ?? []).filter((rule) => rule.name === aclName(list) && !rule.interfaceId);

const bindingsOf = (device: NetworkDevice, list: number): Array<{ portId: string; direction: 'in' | 'out' }> => {
  const seen = new Map<string, { portId: string; direction: 'in' | 'out' }>();
  for (const rule of device.aclRules ?? []) {
    if (rule.name !== aclName(list) || !rule.interfaceId) continue;
    seen.set(`${rule.interfaceId}|${rule.direction}`, {
      portId: rule.interfaceId,
      direction: rule.direction as 'in' | 'out',
    });
  }
  return [...seen.values()];
};

/** Rebuilds the bound copies of one list from its templates, for the given port bindings. */
const writeBindings = (
  device: NetworkDevice,
  list: number,
  bindings: Array<{ portId: string; direction: 'in' | 'out' }>,
  newId: () => string,
): void => {
  const others = (device.aclRules ?? []).filter((rule) => rule.name !== aclName(list));
  const templates = templatesOf(device, list);
  // As on a real device, a port may name a list that has no lines yet. The binding is kept as a
  // "permit any" copy, so everything passes until the first line of the list replaces it.
  const open: AclRule = {
    id: '',
    name: aclName(list),
    action: 'permit',
    protocol: 'any',
    source: 'any',
    destination: 'any',
  };
  const copies = bindings.flatMap((binding) =>
    (templates.length > 0 ? templates : [open]).map((rule) => ({
      ...rule,
      id: newId(),
      interfaceId: binding.portId,
      direction: binding.direction,
      hits: 0,
    })),
  );
  device.aclRules = [...others, ...templates, ...copies];
};

const selectedPort = (device: NetworkDevice) => {
  const id = device.cliState.currentInterfaceId;
  return id ? device.ports.find((port) => port.id === id) : undefined;
};

/** router ospf <id>: enters the OSPF router view. */
export class IosRouterOspfCommand extends Command {
  readonly name = 'ios router ospf';
  readonly description = 'Enter OSPF router view';
  readonly vendor = 'cisco';
  readonly requiredView = ['system-view'];

  canHandle(context: CommandContext): boolean {
    return context.args[0]?.toLowerCase() === 'router' && context.args[1]?.toLowerCase() === 'ospf';
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    const id = Number(context.args[2]);
    if (!/^\d+$/.test(context.args[2] ?? '') || id < 1 || id > 65535) {
      return { valid: false, error: 'Error: router ospf <process-id 1-65535>' };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device } = context;
    device.ospfEnabled = true;
    device.cliState.view = 'ospf-view';
    return this.createOutput([], device);
  }
}

/** OSPF words are answered everywhere a DHCP pool or BGP does not use them, so a wrong mode is named. */
const ROUTER_WORDS_VIEW = (context: CommandContext): boolean =>
  context.device.cliState.view !== 'pool-view' && context.device.cliState.view !== 'bgp-view';

/** router-id <ip> inside the OSPF router view. */
export class IosOspfRouterIdCommand extends Command {
  readonly name = 'ios ospf router-id';
  readonly description = 'Set the OSPF router ID';
  readonly vendor = 'cisco';
  readonly requiredView = ['ospf-view'];

  canHandle(context: CommandContext): boolean {
    return context.args[0]?.toLowerCase() === 'router-id' && ROUTER_WORDS_VIEW(context);
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    if (ipToInt(context.args[1] ?? '') === null || context.args.length !== 2) {
      return { valid: false, error: 'Error: router-id <ip>' };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    device.routerId = args[1];
    return this.createOutput([], device);
  }
}

/** network <ip> <wildcard> area <id> inside the OSPF router view. */
export class IosOspfNetworkCommand extends Command {
  readonly name = 'ios ospf network';
  readonly description = 'Advertise a network in an OSPF area';
  readonly vendor = 'cisco';
  readonly requiredView = ['ospf-view'];

  canHandle(context: CommandContext): boolean {
    return context.args[0]?.toLowerCase() === 'network' && ROUTER_WORDS_VIEW(context);
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    const { args } = context;
    const ok =
      args.length === 5 &&
      ipToInt(args[1] ?? '') !== null &&
      ipToInt(args[2] ?? '') !== null &&
      args[3]?.toLowerCase() === 'area' &&
      /^\d+$/.test(args[4] ?? '');
    return ok ? { valid: true } : { valid: false, error: 'Error: network <ip> <wildcard> area <id>' };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const area = String(Number(args[4]));
    const kept = (device.ospfLsdb ?? []).filter(
      (entry) => !(entry.type === 'network' && entry.network === args[1] && entry.wildcard === args[2]),
    );
    device.ospfLsdb = [...kept, { type: 'network', network: args[1], wildcard: args[2], area, advertisedBy: device.hostname }];
    device.ospfEnabled = true;
    return this.createOutput([], device);
  }
}

/** no network <ip> <wildcard> area <id> inside the OSPF router view. */
export class IosNoOspfNetworkCommand extends Command {
  readonly name = 'ios no ospf network';
  readonly description = 'Remove an OSPF network statement';
  readonly vendor = 'cisco';
  readonly requiredView = ['ospf-view'];

  canHandle(context: CommandContext): boolean {
    return (
      context.args[0]?.toLowerCase() === 'no' &&
      context.args[1]?.toLowerCase() === 'network' &&
      ROUTER_WORDS_VIEW(context)
    );
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    const { args } = context;
    const ok =
      args.length === 6 &&
      ipToInt(args[2] ?? '') !== null &&
      ipToInt(args[3] ?? '') !== null &&
      args[4]?.toLowerCase() === 'area' &&
      /^\d+$/.test(args[5] ?? '');
    return ok ? { valid: true } : { valid: false, error: 'Error: no network <ip> <wildcard> area <id>' };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    if (!removeOspfNetwork(device, args[2], args[3], args[5])) {
      return this.createError('The network statement does not exist.');
    }
    return this.createOutput([], device);
  }
}

/** vlan <id>: creates the VLAN and enters VLAN view. */
export class IosVlanCommand extends Command {
  readonly name = 'ios vlan';
  readonly description = 'Create a VLAN and enter VLAN view';
  readonly vendor = 'cisco';
  readonly requiredView = ['system-view'];

  canHandle(context: CommandContext): boolean {
    return context.args[0]?.toLowerCase() === 'vlan';
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    const id = Number(context.args[1]);
    if (context.args.length !== 2 || !/^\d+$/.test(context.args[1] ?? '')) {
      return { valid: false, error: 'Error: vlan <id>' };
    }
    const check = validateVlanId(id);
    return check.valid ? { valid: true } : { valid: false, error: `Error: ${check.error ?? 'invalid VLAN ID'}` };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const id = Number(args[1]);
    if (!device.vlans.includes(id)) device.vlans = [...device.vlans, id].sort((a, b) => a - b);
    device.cliState.view = 'vlan-view';
    device.cliState.currentVlanId = id;
    return this.createOutput([], device);
  }
}

/** name <text> inside VLAN view: stores the name of the VLAN being configured. */
export class IosVlanNameCommand extends Command {
  readonly name = 'ios vlan name';
  readonly description = 'Name the VLAN being configured';
  readonly vendor = 'cisco';
  readonly requiredView = ['vlan-view'];

  canHandle(context: CommandContext): boolean {
    return context.args[0]?.toLowerCase() === 'name' && context.device.cliState.view === 'vlan-view';
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    const name = context.args.slice(1).join(' ');
    if (name === '' || name.length > 32) return { valid: false, error: 'Error: name <text>, up to 32 characters.' };
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const vlanId = device.cliState.currentVlanId;
    if (vlanId === undefined || vlanId === null) return this.createError('Error: no VLAN selected.');
    setVlanName(device, vlanId, args.slice(1).join(' '));
    return this.createOutput([], device);
  }
}

/** no vlan <id>: deletes a VLAN. Ports still set to it stop forwarding, as on a Cisco switch. */
export class IosNoVlanCommand extends Command {
  readonly name = 'ios no vlan';
  readonly description = 'Delete a VLAN';
  readonly vendor = 'cisco';
  readonly requiredView = ['system-view'];

  canHandle(context: CommandContext): boolean {
    return context.args[0]?.toLowerCase() === 'no' && context.args[1]?.toLowerCase() === 'vlan';
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    if (context.args.length !== 3 || !/^\d+$/.test(context.args[2] ?? '')) {
      return { valid: false, error: 'Error: no vlan <id>' };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const id = Number(args[2]);
    if (id === 1) return this.createError('Error: default VLAN 1 may not be deleted.');
    device.vlans = device.vlans.filter((vlan) => vlan !== id);
    device.vlanNames = (device.vlanNames ?? []).filter((entry) => entry.id !== id);
    return this.createOutput([], device);
  }
}

/** switchport trunk allowed vlan [add|remove] <list>: replaces the list unless add or remove is given. */
export class IosTrunkAllowedVlanCommand extends Command {
  readonly name = 'ios trunk allowed vlan';
  readonly description = 'Set the VLANs a trunk carries';
  readonly vendor = 'cisco';
  readonly requiredView = ['interface-view'];

  canHandle(context: CommandContext): boolean {
    const { args } = context;
    return (
      args[0]?.toLowerCase() === 'switchport' &&
      args[1]?.toLowerCase() === 'trunk' &&
      args[2]?.toLowerCase() === 'allowed' &&
      args[3]?.toLowerCase() === 'vlan'
    );
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    const words = context.args.slice(4);
    const list = /^(add|remove)$/i.test(words[0] ?? '') ? words.slice(1) : words;
    if (list.length === 0 || parseVlanList(list) === null) {
      return { valid: false, error: 'Error: switchport trunk allowed vlan [add|remove] <ids | id-id | all>' };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const port = selectedPort(device);
    if (!port) return this.createError('Interface not selected or not a physical port.');
    const words = args.slice(4);
    const mode = (words[0] ?? '').toLowerCase();
    const listWords = mode === 'add' || mode === 'remove' ? words.slice(1) : words;
    const ids = parseVlanList(listWords) ?? [];
    const current = port.config.allowedVlans ?? [];
    if (mode === 'add') port.config.allowedVlans = [...new Set([...current, ...ids])];
    else if (mode === 'remove') port.config.allowedVlans = current.filter((id) => !ids.includes(id));
    else port.config.allowedVlans = [...new Set(ids)];
    return this.createOutput([], device);
  }
}

/** switchport trunk native vlan <id>: untagged frames on the trunk belong to this VLAN. */
export class IosTrunkNativeVlanCommand extends Command {
  readonly name = 'ios trunk native vlan';
  readonly description = 'Set the native VLAN of a trunk port';
  readonly vendor = 'cisco';
  readonly requiredView = ['interface-view'];

  canHandle(context: CommandContext): boolean {
    const { args } = context;
    const offset = args[0]?.toLowerCase() === 'no' ? 1 : 0;
    return (
      args[offset]?.toLowerCase() === 'switchport' &&
      args[offset + 1]?.toLowerCase() === 'trunk' &&
      args[offset + 2]?.toLowerCase() === 'native' &&
      args[offset + 3]?.toLowerCase() === 'vlan'
    );
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    if (context.args[0]?.toLowerCase() === 'no') return { valid: true };
    const vlanId = Number.parseInt(context.args[4], 10);
    if (Number.isNaN(vlanId) || vlanId < 1 || vlanId > 4094) {
      return { valid: false, error: 'Error: switchport trunk native vlan <id>' };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const port = selectedPort(device);
    if (!port) return this.createError('Interface not selected or not a physical port.');
    if (port.config.mode !== 'trunk') return this.createError('Error: the port is not a trunk.');
    const undo = args[0]?.toLowerCase() === 'no';
    const vlanId = undo ? 1 : Number.parseInt(args[4], 10);
    if (vlanId !== 1 && !device.vlans.includes(vlanId)) return this.createError('VLAN not found.');
    port.config.nativeVlan = vlanId;
    return this.createOutput([], device);
  }
}

/** access-list <100-199> permit|deny ...: an extended entry, kept until an interface uses the list. */
export class IosAccessListCommand extends Command {
  readonly name = 'ios access-list';
  readonly description = 'Add an extended access list entry';
  readonly vendor = 'cisco';
  readonly requiredView = ['system-view'];

  /** Takes only well-formed extended entries; anything else goes on to the NAT list command, which reports it. */
  canHandle(context: CommandContext): boolean {
    return (
      context.args[0]?.toLowerCase() === 'access-list' &&
      EXTENDED_ACL.test(context.args[1] ?? '') &&
      parseAccessEntry(context.args.slice(2)).ok
    );
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    const parsed = parseAccessEntry(context.args.slice(2));
    return parsed.ok ? { valid: true } : { valid: false, error: parsed.error };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args, utils } = context;
    const list = Number(args[1]);
    const parsed = parseAccessEntry(args.slice(2));
    if (!parsed.ok) return this.createError(parsed.error);
    const entry = parsed.value;
    const template: AclRule = {
      id: utils.generateUUID(),
      name: aclName(list),
      action: entry.action,
      protocol: entry.protocol,
      source: entry.srcCidr ?? 'any',
      destination: entry.dstCidr ?? 'any',
      srcCidr: entry.srcCidr,
      dstCidr: entry.dstCidr,
      dstPort: entry.dstPort,
      hits: 0,
    };
    device.aclRules = [...(device.aclRules ?? []), template];
    writeBindings(device, list, bindingsOf(device, list), utils.generateUUID);
    return this.createOutput([], device);
  }
}

/** ip access-group <100-199> in|out, and no ip access-group: applies a list to the selected port. */
export class IosIpAccessGroupCommand extends Command {
  readonly name = 'ios ip access-group';
  readonly description = 'Apply an access list to an interface';
  readonly vendor = 'cisco';
  readonly requiredView = ['interface-view'];

  canHandle(context: CommandContext): boolean {
    const { args } = context;
    return (
      (args[0]?.toLowerCase() === 'ip' && args[1]?.toLowerCase() === 'access-group') ||
      (args[0]?.toLowerCase() === 'no' && args[1]?.toLowerCase() === 'ip' && args[2]?.toLowerCase() === 'access-group')
    );
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    const offset = context.args[0]?.toLowerCase() === 'no' ? 1 : 0;
    const list = context.args[2 + offset] ?? '';
    const direction = (context.args[3 + offset] ?? '').toLowerCase();
    // Standard lists (1-99) are only used by NAT in this simulator; applying one to an interface is not modelled yet.
    if (/^(\d{1,2})$/.test(list) && Number(list) >= 1 && Number(list) <= 99) {
      return {
        valid: false,
        error: 'Error: standard access lists (1-99) cannot be applied to an interface in this simulator; use an extended list (100-199).',
      };
    }
    if (!EXTENDED_ACL.test(list) || (direction !== 'in' && direction !== 'out')) {
      return { valid: false, error: 'Error: ip access-group <100-199> in|out' };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args, utils } = context;
    const removing = args[0]?.toLowerCase() === 'no';
    const offset = removing ? 1 : 0;
    const list = Number(args[2 + offset]);
    const direction = args[3 + offset].toLowerCase() as 'in' | 'out';
    const port = selectedPort(device);
    if (!port) return this.createError('Interface not selected or not a physical port.');

    const otherList = (device.aclRules ?? []).find(
      (rule) =>
        rule.interfaceId === port.id && rule.direction === direction && rule.name !== aclName(list),
    );
    if (!removing && otherList) {
      return this.createError('Another access list is already applied in that direction on this interface.');
    }

    const bindings = bindingsOf(device, list).filter(
      (binding) => !(binding.portId === port.id && binding.direction === direction),
    );
    if (!removing) bindings.push({ portId: port.id, direction });
    writeBindings(device, list, bindings, utils.generateUUID);
    return this.createOutput([], device);
  }
}

/** show access-lists: lists the extended entries and where they are applied. */
export class IosShowAccessListsCommand extends Command {
  readonly name = 'ios show access-lists';
  readonly description = 'Show the extended access lists';
  readonly purpose = 'acl-list';
  readonly vendor = 'cisco';

  canHandle(context: CommandContext): boolean {
    const cmd = context.normalizedCommand.toLowerCase();
    return cmd === 'show access-lists' || cmd === 'show ip access-lists';
  }

  execute(context: CommandContext): CommandResult {
    const { device } = context;
    const lists = new Map<number, AclRule[]>();
    for (const rule of device.aclRules ?? []) {
      const match = /^acl-(\d+)$/.exec(rule.name ?? '');
      if (!match || rule.interfaceId) continue;
      lists.set(Number(match[1]), [...(lists.get(Number(match[1])) ?? []), rule]);
    }
    if (lists.size === 0) return this.createOutput(['No access lists are defined.'], device);

    const lines: string[] = [];
    for (const [list, rules] of [...lists.entries()].sort((a, b) => a[0] - b[0])) {
      lines.push(`Extended IP access list ${list}`);
      rules.forEach((rule, index) => {
        const eq = rule.dstPort !== undefined ? ` eq ${rule.dstPort}` : '';
        lines.push(`    ${(index + 1) * 10} ${rule.action} ${rule.protocol === 'any' ? 'ip' : rule.protocol} ${describeAddress(rule.srcCidr)} ${describeAddress(rule.dstCidr)}${eq}`);
      });
      for (const binding of bindingsOf(device, list)) {
        const port = device.ports.find((p) => p.id === binding.portId);
        lines.push(`    applied to ${port?.name ?? binding.portId} ${binding.direction}`);
      }
    }
    return this.createOutput(lines, device);
  }
}

/** "any", "host a.b.c.d" or "a.b.c.d wildcard" for display. */
export const describeAddress = (cidr?: string): string => {
  if (!cidr) return 'any';
  const [address, prefixText] = cidr.split('/');
  const prefix = Number(prefixText);
  if (prefix === 32) return `host ${address}`;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return `${address} ${intToIp((~mask) >>> 0)}`;
};

export const IOS_COMMANDS: readonly Command[] = [
  new IosRouterOspfCommand(),
  new IosOspfRouterIdCommand(),
  new IosOspfNetworkCommand(),
  new IosNoOspfNetworkCommand(),
  new IosVlanCommand(),
  new IosVlanNameCommand(),
  new IosNoVlanCommand(),
  new IosTrunkAllowedVlanCommand(),
  new IosTrunkNativeVlanCommand(),
  new IosAccessListCommand(),
  new IosIpAccessGroupCommand(),
  new IosShowAccessListsCommand(),
];
