/**
 * IPv6 console commands (Cisco IOS style). Registered by the feature loader.
 * Each command edits the device it is given and reports IOS-style errors
 * ("% ...") instead of throwing.
 */

import { wrongViewError } from '../../utils/viewText';
import type { ICommand, CommandContext, CommandResult } from '../../store/slices/cli/commands/base/Command';
import type { NetworkDevice } from '../../types/NetworkTypes';
import { formatIpv6, formatPrefix, parseIpv6, parsePrefix } from './domain/address';
import {
  MAX_IPV6_ENTRIES,
  MAX_IPV6_ROUTES,
  ipv6Of,
  ipv6PortOf,
  isHost,
  localAddresses,
  parseInterfaceAddress,
} from './domain/model';
import { withLineState } from '../../utils/linkState';

/** True for the `no` form of a command. */
const isNegated = (args: string[]): boolean => args[0]?.toLowerCase() === 'no';

const lower = (args: string[], i: number): string | undefined => args[i]?.toLowerCase();

const selectedPort = (device: NetworkDevice) => {
  const id = device.cliState.currentInterfaceId;
  return device.ports.find((p) => p.id === id);
};

const requireView = (device: NetworkDevice, view: string): string | null =>
  device.cliState.view === view ? null : wrongViewError(device, [view]);

const emptyResult = (device: NetworkDevice, lines: string[] = []): CommandResult => ({ output: lines, device });

/** `ipv6 unicast-routing` and its `no` form, in system view. */
export class Ipv6UnicastRoutingCommand implements ICommand {
  readonly name = 'ipv6 unicast-routing';
  readonly description = 'Enable IPv6 forwarding on the router';
  readonly vendor = null;

  canHandle({ args }: CommandContext): boolean {
    return (lower(args, 0) === 'ipv6' && lower(args, 1) === 'unicast-routing')
      || (isNegated(args) && lower(args, 1) === 'ipv6' && lower(args, 2) === 'unicast-routing');
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const err = requireView(context.device, 'system-view');
    return err ? { valid: false, error: err } : { valid: true };
  }

  execute({ device, args }: CommandContext): CommandResult {
    ipv6Of(device).ipv6UnicastRouting = !isNegated(args);
    return emptyResult(device);
  }
}

/** `ipv6 route <prefix>/<len> <next-hop>` and `no ipv6 route ...`, in system view. */
export class Ipv6RouteCommand implements ICommand {
  readonly name = 'ipv6 route';
  readonly description = 'Configure an IPv6 static route';
  readonly vendor = null;

  canHandle({ args }: CommandContext): boolean {
    return (lower(args, 0) === 'ipv6' && lower(args, 1) === 'route')
      || (isNegated(args) && lower(args, 1) === 'ipv6' && lower(args, 2) === 'route');
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const err = requireView(context.device, 'system-view');
    if (err) return { valid: false, error: err };
    const words = context.args.slice(isNegated(context.args) ? 3 : 2);
    if (words.length < (isNegated(context.args) ? 1 : 2)) {
      return { valid: false, error: '% Incomplete command. Use: ipv6 route <prefix>/<len> <next-hop>' };
    }
    return { valid: true };
  }

  execute({ device, args }: CommandContext): CommandResult {
    const negate = isNegated(args);
    const words = args.slice(negate ? 3 : 2);
    const prefix = parsePrefix(words[0]);
    if (!prefix.ok) return emptyResult(device, [`% ${prefix.error}`]);
    const prefixText = formatPrefix(prefix.value.groups, prefix.value.length);
    const routes = ipv6Of(device).ipv6Routes ?? [];

    if (negate) {
      const kept = routes.filter((r) => r.split(' ')[0] !== prefixText);
      ipv6Of(device).ipv6Routes = kept;
      return emptyResult(device);
    }

    const nh = parseIpv6(words[1]);
    if (!nh.ok) return emptyResult(device, [`% ${nh.error}`]);
    const nhText = formatIpv6(nh.value);
    const entry = `${prefixText} ${nhText}`;
    if (routes.includes(entry)) return emptyResult(device);
    if (routes.length >= MAX_IPV6_ROUTES) return emptyResult(device, ['% Too many IPv6 routes.']);
    // One route per prefix in this simulator: a new next hop replaces the old one.
    ipv6Of(device).ipv6Routes = [...routes.filter((r) => r.split(' ')[0] !== prefixText), entry];
    return emptyResult(device);
  }
}

/**
 * `ipv6 address ...` and `no ipv6 address [...]`. On a router it is set on the
 * selected interface; on a PC it sets the address of the host's NIC.
 */
export class Ipv6AddressCommand implements ICommand {
  readonly name = 'ipv6 address';
  readonly description = 'Configure an IPv6 address on an interface';
  readonly vendor = null;

  canHandle({ args }: CommandContext): boolean {
    return (lower(args, 0) === 'ipv6' && lower(args, 1) === 'address')
      || (isNegated(args) && lower(args, 1) === 'ipv6' && lower(args, 2) === 'address');
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    if (!isHost(context.device)) {
      const err = requireView(context.device, 'interface-view');
      if (err) return { valid: false, error: err };
    }
    return { valid: true };
  }

  execute({ device, args }: CommandContext): CommandResult {
    const negate = isNegated(args);
    const words = args.slice(negate ? 3 : 2);
    const port = isHost(device) ? device.ports[0] : selectedPort(device);
    if (!port) return emptyResult(device, ['% Interface not selected.']);
    const cfg = ipv6PortOf(port);
    const entries = cfg.ipv6Addresses ?? [];

    if (negate && words.length === 0) {
      cfg.ipv6Addresses = entries.filter((e) => e === 'enable');
      return emptyResult(device);
    }

    const parsed = parseInterfaceAddress(words);
    if (!parsed.ok) return emptyResult(device, [parsed.error]);
    if (negate) {
      cfg.ipv6Addresses = entries.filter((e) => e !== parsed.value.text);
      return emptyResult(device);
    }
    if (entries.includes(parsed.value.text)) return emptyResult(device);
    if (entries.length >= MAX_IPV6_ENTRIES) return emptyResult(device, ['% Too many IPv6 addresses on this interface.']);
    cfg.ipv6Addresses = [...entries, parsed.value.text];
    return emptyResult(device);
  }
}

/** `ipv6 enable` and `no ipv6 enable` on a router interface (interface view). */
export class Ipv6EnableCommand implements ICommand {
  readonly name = 'ipv6 enable';
  readonly description = 'Enable IPv6 on an interface without a global address';
  readonly vendor = null;

  canHandle({ args }: CommandContext): boolean {
    return (lower(args, 0) === 'ipv6' && lower(args, 1) === 'enable')
      || (isNegated(args) && lower(args, 1) === 'ipv6' && lower(args, 2) === 'enable');
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const err = requireView(context.device, 'interface-view');
    return err ? { valid: false, error: err } : { valid: true };
  }

  execute({ device, args }: CommandContext): CommandResult {
    const port = selectedPort(device);
    if (!port) return emptyResult(device, ['% Interface not selected.']);
    const cfg = ipv6PortOf(port);
    const entries = cfg.ipv6Addresses ?? [];
    cfg.ipv6Addresses = isNegated(args)
      ? entries.filter((e) => e !== 'enable')
      : entries.includes('enable') ? entries : [...entries, 'enable'];
    return emptyResult(device);
  }
}

/** `ipv6 gateway <address>` on a PC, and `no ipv6 gateway`. */
export class Ipv6GatewayCommand implements ICommand {
  readonly name = 'ipv6 gateway';
  readonly description = 'Set the IPv6 gateway of a PC';
  readonly vendor = null;

  canHandle({ device, args }: CommandContext): boolean {
    return isHost(device) && ((lower(args, 0) === 'ipv6' && lower(args, 1) === 'gateway')
      || (isNegated(args) && lower(args, 1) === 'ipv6' && lower(args, 2) === 'gateway'));
  }

  validate(): { valid: boolean; error?: string } {
    return { valid: true };
  }

  execute({ device, args }: CommandContext): CommandResult {
    if (isNegated(args)) {
      delete ipv6Of(device).ipv6DefaultGateway;
      return emptyResult(device);
    }
    const addr = parseIpv6(args[2] ?? '');
    if (!addr.ok) return emptyResult(device, [`% ${addr.error}`]);
    ipv6Of(device).ipv6DefaultGateway = formatIpv6(addr.value);
    return emptyResult(device);
  }
}

const showLines = {
  brief(device: NetworkDevice): string[] {
    const rows = device.ports.map((port) => {
      const addrs = localAddresses(device).filter((a) => a.portId === port.id);
      const status = port.status === 'up' && port.config.enabled !== false ? 'up' : 'down';
      if (addrs.length === 0) return [`${port.name.padEnd(22)} ${'[unassigned]'.padEnd(40)} ${status}`];
      return addrs.map((a) => {
        const text = a.linkLocal && !a.connected ? formatIpv6(a.groups) : `${formatIpv6(a.groups)}/${a.length}`;
        return `${port.name.padEnd(22)} ${text.padEnd(40)} ${status}`;
      });
    });
    return [`${'Interface'.padEnd(22)} ${'IPv6-Address'.padEnd(40)} Status`, ...rows.flat()];
  },
  route(device: NetworkDevice): string[] {
    const connected = localAddresses(device).filter((a) => a.connected && a.up);
    const entries: string[] = [];
    for (const a of connected) {
      const net = formatPrefix(a.groups, a.length);
      entries.push(`C   ${net} [0/0]`, `     via ${a.portName}, directly connected`);
      entries.push(`L   ${formatIpv6(a.groups)}/128 [0/0]`, `     via ${a.portName}, receive`);
    }
    for (const text of ipv6Of(device).ipv6Routes ?? []) {
      const [net, nh] = text.split(' ');
      entries.push(`S   ${net} [1/0]`, `     via ${nh}`);
    }
    const count = entries.filter((l) => !l.startsWith(' ')).length;
    return [`IPv6 Routing Table - ${count} entries`, ...entries];
  },
};

/** `show ipv6 interface brief` (and the short forms) and `show ipv6 route`. */
export class ShowIpv6InterfaceBriefCommand implements ICommand {
  readonly name = 'show ipv6 interface brief';
  readonly description = 'Display IPv6 addresses and status of interfaces';
  readonly vendor = null;

  canHandle({ normalizedCommand }: CommandContext): boolean {
    const cmd = normalizedCommand.toLowerCase();
    return cmd === 'show ipv6 interface brief' || cmd === 'show ipv6 int brief' || cmd === 'show ipv6 int br';
  }

  validate(): { valid: boolean; error?: string } {
    return { valid: true };
  }

  execute({ device, devices, cables }: CommandContext): CommandResult {
    return emptyResult(device, showLines.brief(withLineState(device, devices, cables)));
  }
}

export class ShowIpv6RouteCommand implements ICommand {
  readonly name = 'show ipv6 route';
  readonly description = 'Display the IPv6 routing table';
  readonly vendor = null;

  canHandle({ normalizedCommand }: CommandContext): boolean {
    return normalizedCommand.toLowerCase() === 'show ipv6 route';
  }

  validate(): { valid: boolean; error?: string } {
    return { valid: true };
  }

  execute({ device, devices, cables }: CommandContext): CommandResult {
    return emptyResult(device, showLines.route(withLineState(device, devices, cables)));
  }
}

export const featureCommands: readonly ICommand[] = [
  new Ipv6UnicastRoutingCommand(),
  new Ipv6RouteCommand(),
  new Ipv6AddressCommand(),
  new Ipv6EnableCommand(),
  new Ipv6GatewayCommand(),
  new ShowIpv6InterfaceBriefCommand(),
  new ShowIpv6RouteCommand(),
];
