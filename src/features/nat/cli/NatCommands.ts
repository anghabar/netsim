/**
 * Cisco IOS style NAT commands: interface marks, pools, translation rules,
 * standard access lists, and the show and clear commands for the table.
 * Input is untrusted: every token is checked and sizes are bounded by NAT_LIMITS.
 *
 * Convention: `t` is the command with a leading `no` removed (original case),
 * so `t[0]` is always the first keyword of the command.
 */

import { Command, CommandContext, CommandResult } from '../../../store/slices/cli/commands/base/Command';
import type { NetworkDevice, NetworkPort } from '../../../types/NetworkTypes';
import { maskToPrefix, parseIpv4 } from '../../../utils/ipv4';
import { emptyIpNat, NAT_LIMITS, poolRange, type IpNatState, type NatDynamic, type NatPool } from '../domain/natModel';
import { formatNatStatistics, formatNatTranslations } from '../domain/natFormat';

const NAME_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;

/** IOS style error for a token that is missing (undefined) or unexpected. */
const fail = (device: NetworkDevice, token: string | undefined): CommandResult => ({
  output: [token === undefined ? '% Incomplete command.' : `% Invalid input detected at '^' marker.`],
  device,
});

const say = (device: NetworkDevice, lines: string[]): CommandResult => ({ output: lines, device });

const lowerOf = (text: string | undefined): string => (text ?? '').toLowerCase();

/** Returns the command without a leading `no`, and whether it had one. */
const split = (args: readonly string[]): { neg: boolean; t: string[] } =>
  args[0]?.toLowerCase() === 'no' ? { neg: true, t: args.slice(1) } : { neg: false, t: [...args] };

const normPort = (text: string): string =>
  text.replace(/\s+/g, '').toLowerCase().replace(/^gigabitethernet/, 'ge');

/** Finds a port by its name or id, ignoring case and spaces. */
export const findPortByName = (device: NetworkDevice, name: string): NetworkPort | undefined => {
  const wanted = normPort(name);
  return device.ports.find((p) => normPort(p.name) === wanted || normPort(p.id) === wanted);
};

const ensureNat = (device: NetworkDevice): IpNatState => {
  device.ipNat = device.ipNat ?? emptyIpNat();
  return device.ipNat;
};

const dotted = (text: string | undefined): string | null =>
  text !== undefined && parseIpv4(text) !== null ? text : null;

const sameRule = (a: NatDynamic, b: NatDynamic): boolean =>
  a.acl === b.acl && a.pool === b.pool && a.iface === b.iface && a.overload === b.overload;

abstract class NatCommand extends Command {
  readonly vendor = 'cisco';
}

/** ip nat inside | outside, in interface view, and their no forms. */
export class IpNatInterfaceCommand extends NatCommand {
  readonly name = 'ip nat interface';
  readonly description = 'Mark the current interface as NAT inside or outside';
  readonly requiredView = ['interface-view'];

  canHandle(context: CommandContext): boolean {
    const { t } = split(context.args);
    return (
      t.length === 3 &&
      lowerOf(t[0]) === 'ip' &&
      lowerOf(t[1]) === 'nat' &&
      (lowerOf(t[2]) === 'inside' || lowerOf(t[2]) === 'outside')
    );
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const { neg, t } = split(args);
    const port = device.cliState.currentInterfaceId
      ? device.ports.find((p) => p.id === device.cliState.currentInterfaceId)
      : undefined;
    if (!port) return say(device, ['% NAT can only be set on a physical interface.']);

    const state = ensureNat(device);
    const role = lowerOf(t[2]) === 'inside' ? 'insideIfaces' : 'outsideIfaces';
    const other = role === 'insideIfaces' ? 'outsideIfaces' : 'insideIfaces';
    if (!neg && state[other].includes(port.id)) {
      return say(device, ['% An interface cannot be both NAT inside and NAT outside.']);
    }
    state[role] = neg
      ? state[role].filter((id) => id !== port.id)
      : state[role].includes(port.id) ? state[role] : [...state[role], port.id];
    return say(device, []);
  }
}

/** ip nat pool <name> <first> <last> netmask <mask>, and no ip nat pool <name>. */
export class IpNatPoolCommand extends NatCommand {
  readonly name = 'ip nat pool';
  readonly description = 'Define an address pool for NAT';
  readonly requiredView = ['system-view'];

  canHandle(context: CommandContext): boolean {
    const { t } = split(context.args);
    return lowerOf(t[0]) === 'ip' && lowerOf(t[1]) === 'nat' && lowerOf(t[2]) === 'pool';
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const { neg, t } = split(args);
    const state = ensureNat(device);
    const name = t[3];

    if (neg) {
      if (t.length > 4) return fail(device, t[4]);
      if (name === undefined) return fail(device, undefined);
      if (!state.pools.some((p) => p.name === name)) return say(device, [`% Pool ${name} not found.`]);
      if (state.dynamics.some((d) => d.pool === name)) return say(device, [`% Pool ${name} is used by a NAT rule.`]);
      state.pools = state.pools.filter((p) => p.name !== name);
      return say(device, []);
    }

    if (t.length < 8) return fail(device, undefined);
    if (t.length > 8) return fail(device, t[8]);
    if (name === undefined || !NAME_PATTERN.test(name)) return fail(device, name);
    const first = dotted(t[4]);
    const last = dotted(t[5]);
    if (!first) return fail(device, t[4]);
    if (!last) return fail(device, t[5]);
    if (lowerOf(t[6]) !== 'netmask') return fail(device, t[6]);
    const prefix = maskToPrefix(t[7]);
    if (prefix === null) return say(device, ['% Invalid netmask.']);
    if (state.pools.some((p) => p.name === name)) return say(device, [`% Pool ${name} already exists.`]);
    if (state.pools.length >= NAT_LIMITS.pools) {
      return say(device, [`% At most ${NAT_LIMITS.pools} pools can be defined.`]);
    }

    const pool: NatPool = { name, first, last, prefix };
    if (!poolRange(pool)) {
      const span = (parseIpv4(last) ?? 0) - (parseIpv4(first) ?? 0);
      return say(device, [
        span < 0
          ? '% The last address is below the first address.'
          : `% A pool holds at most ${NAT_LIMITS.poolAddresses} addresses.`,
      ]);
    }
    state.pools = [...state.pools, pool];
    return say(device, []);
  }
}

/**
 * ip nat inside source static <inside> <outside>
 * ip nat inside source list <1-99> pool <name> [overload]
 * ip nat inside source list <1-99> interface <name> overload
 * and the no forms of each.
 */
export class IpNatSourceCommand extends NatCommand {
  readonly name = 'ip nat inside source';
  readonly description = 'Translate inside addresses: static, pool, or interface overload';
  readonly requiredView = ['system-view'];

  canHandle(context: CommandContext): boolean {
    const { t } = split(context.args);
    return lowerOf(t[0]) === 'ip' && lowerOf(t[1]) === 'nat' && lowerOf(t[2]) === 'inside' && lowerOf(t[3]) === 'source';
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const { neg, t } = split(args);
    const state = ensureNat(device);
    const kind = lowerOf(t[4]);

    if (kind === 'static') {
      if (t.length < 7) return fail(device, undefined);
      if (t.length > 7) return fail(device, t[7]);
      const inside = dotted(t[5]);
      const outside = dotted(t[6]);
      if (!inside) return fail(device, t[5]);
      if (!outside) return fail(device, t[6]);
      if (neg) {
        const before = state.statics.length;
        state.statics = state.statics.filter((s) => !(s.inside === inside && s.outside === outside));
        return say(device, state.statics.length === before ? ['% Static entry not found.'] : []);
      }
      if (state.statics.some((s) => s.inside === inside)) {
        return say(device, [`% A static entry for ${inside} already exists.`]);
      }
      if (state.statics.length >= NAT_LIMITS.statics) {
        return say(device, [`% At most ${NAT_LIMITS.statics} static entries can be defined.`]);
      }
      state.statics = [...state.statics, { inside, outside }];
      return say(device, []);
    }

    if (kind !== 'list') return fail(device, t[4]);
    const aclText = t[5];
    if (aclText === undefined) return fail(device, undefined);
    if (!/^\d{1,2}$/.test(aclText) || Number(aclText) < 1 || Number(aclText) > 99) return fail(device, aclText);
    const acl = Number(aclText);
    const via = lowerOf(t[6]);

    let rule: NatDynamic;
    let expected: number;
    if (via === 'pool') {
      if (t[7] === undefined) return fail(device, undefined);
      const pool = t[7];
      const overload = lowerOf(t[8]) === 'overload';
      if (t[8] !== undefined && !overload) return fail(device, t[8]);
      expected = overload ? 9 : 8;
      if (!state.pools.some((p) => p.name === pool)) return say(device, [`% Pool ${pool} not found.`]);
      rule = { acl, pool, overload };
    } else if (via === 'interface') {
      if (t[7] === undefined) return fail(device, undefined);
      if (t[8] === undefined) return fail(device, undefined);
      if (lowerOf(t[8]) !== 'overload') return fail(device, t[8]);
      expected = 9;
      const port = findPortByName(device, t[7]);
      if (!port) return say(device, [`% Interface ${t[7]} not found.`]);
      if (port.config.ipAddress === undefined) return say(device, [`% Interface ${t[7]} has no IP address.`]);
      rule = { acl, iface: port.id, overload: true };
    } else {
      return fail(device, t[6]);
    }
    if (t.length > expected) return fail(device, t[expected]);

    if (neg) {
      if (!state.dynamics.some((d) => sameRule(d, rule))) return say(device, ['% NAT rule not found.']);
      state.dynamics = state.dynamics.filter((d) => !sameRule(d, rule));
      return say(device, []);
    }
    if (state.dynamics.some((d) => sameRule(d, rule))) return say(device, ['% This NAT rule already exists.']);
    if (state.dynamics.length >= NAT_LIMITS.dynamics) {
      return say(device, [`% At most ${NAT_LIMITS.dynamics} NAT rules can be defined.`]);
    }
    state.dynamics = [...state.dynamics, rule];
    return say(device, []);
  }
}

/** access-list <1-99> permit|deny any | host <addr> | <addr> [<wildcard>], and no access-list <n>. */
export class AccessListCommand extends NatCommand {
  readonly name = 'access-list';
  readonly description = 'Standard access list used by NAT (numbers 1 to 99)';
  readonly requiredView = ['system-view'];

  canHandle(context: CommandContext): boolean {
    return lowerOf(split(context.args).t[0]) === 'access-list';
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const { neg, t } = split(args);
    const state = ensureNat(device);
    if (t[1] === undefined) return fail(device, undefined);
    if (!/^\d{1,2}$/.test(t[1]) || Number(t[1]) < 1 || Number(t[1]) > 99) return fail(device, t[1]);
    const list = Number(t[1]);

    if (neg) {
      if (t.length > 2) return fail(device, t[2]);
      if (!state.acl.some((l) => l.list === list)) return say(device, [`% Access list ${list} not found.`]);
      state.acl = state.acl.filter((l) => l.list !== list);
      return say(device, []);
    }

    const action = lowerOf(t[2]);
    if (action !== 'permit' && action !== 'deny') return fail(device, t[2]);
    let address: string;
    let wildcard = '0.0.0.0';
    let used: number;
    if (lowerOf(t[3]) === 'any') {
      address = '0.0.0.0';
      wildcard = '255.255.255.255';
      used = 4;
    } else if (lowerOf(t[3]) === 'host') {
      const host = dotted(t[4]);
      if (!host) return fail(device, t[4]);
      address = host;
      used = 5;
    } else {
      const net = dotted(t[3]);
      if (!net) return fail(device, t[3]);
      address = net;
      used = 4;
      if (t[4] !== undefined) {
        const w = dotted(t[4]);
        if (!w) return fail(device, t[4]);
        wildcard = w;
        used = 5;
      }
    }
    if (t.length > used) return fail(device, t[used]);
    if (state.acl.length >= NAT_LIMITS.aclLines) {
      return say(device, [`% At most ${NAT_LIMITS.aclLines} access list lines can be defined.`]);
    }
    state.acl = [...state.acl, { list, action, address, wildcard }];
    return say(device, []);
  }
}

/** show ip nat translations | statistics. */
export class ShowIpNatCommand extends NatCommand {
  readonly name = 'show ip nat';
  readonly description = 'Show NAT translations or statistics';

  canHandle(context: CommandContext): boolean {
    const low = context.args.map((a) => a.toLowerCase()).join(' ');
    return low === 'show ip nat translations' || low === 'show ip nat translation' || low === 'show ip nat statistics';
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const statistics = lowerOf(args[3]) === 'statistics';
    return say(device, statistics ? formatNatStatistics(device) : formatNatTranslations(device.ipNat));
  }
}

/** clear ip nat translation * removes dynamic entries; static entries stay. */
export class ClearIpNatCommand extends NatCommand {
  readonly name = 'clear ip nat translation';
  readonly description = 'Remove dynamic NAT translations';

  canHandle(context: CommandContext): boolean {
    const low = context.args.map((a) => a.toLowerCase());
    return low[0] === 'clear' && low[1] === 'ip' && low[2] === 'nat' && low[3] === 'translation';
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    if (args.length < 5) return fail(device, undefined);
    if (args[4] !== '*') return fail(device, args[4]);
    if (args.length > 5) return fail(device, args[5]);
    if (device.ipNat) {
      device.ipNat.translations = device.ipNat.translations.filter((t) => t.kind === 'static');
    }
    return say(device, []);
  }
}

export const natCommands = [
  new IpNatInterfaceCommand(),
  new IpNatPoolCommand(),
  new IpNatSourceCommand(),
  new AccessListCommand(),
  new ShowIpNatCommand(),
  new ClearIpNatCommand(),
] as const;
