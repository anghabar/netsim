/**
 * IOS IP Route Command - Configure static route (Cisco IOS syntax)
 * Handles: ip route <network> <mask> <next-hop> [distance]
 * The mask is dotted (255.255.255.0) or a prefix length (24). The distance
 * (administrative distance) defaults to 1, as in IOS.
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { maskToPrefix, parseIpv4 } from '../../../../../utils/ipv4.js';
import { IOS_STATIC_PREFERENCE } from '../../../../../utils/routing/preference.js';

const USAGE = 'Error: Usage ip route <network> <mask> <next-hop> [distance]';

const prefixOf = (text: string): number | null => {
  if (text.includes('.')) return maskToPrefix(text);
  const n = Number(text);
  return Number.isInteger(n) && n >= 0 && n <= 32 ? n : null;
};

export class IosIpRouteCommand extends Command {
  readonly name = 'ip route';
  readonly description = 'Configure static route (IOS syntax)';
  readonly purpose = 'static-route';
  readonly vendor = 'cisco';
  readonly requiredView = ['system-view'];

  canHandle(context: CommandContext): boolean {
    const { args } = context;
    return context.profile.id === 'cisco' && args[0]?.toLowerCase() === 'ip' && args[1]?.toLowerCase() === 'route';
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) {
      return viewCheck;
    }
    const { args } = context;
    if (args.length < 5 || args.length > 6) {
      return { valid: false, error: USAGE };
    }
    const [, , net, mask, hop, distance] = args;
    if (parseIpv4(net) === null || parseIpv4(hop) === null || prefixOf(mask) === null) {
      return { valid: false, error: USAGE };
    }
    if (distance !== undefined && (!/^\d+$/.test(distance) || Number(distance) < 1 || Number(distance) > 255)) {
      return { valid: false, error: USAGE };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const [, , net, mask, hop, distance] = args;
    const route = {
      destination: net,
      mask: prefixOf(mask) ?? 24,
      proto: 'Static' as const,
      pre: distance === undefined ? IOS_STATIC_PREFERENCE : Number(distance),
      cost: 0,
      nextHop: hop,
      interface: ''
    };
    // Writing the same route again replaces it, so it can be given a new distance.
    const others = (device.routingTable || []).filter(
      (r) => !(r.proto === 'Static' && r.destination === net && r.mask === route.mask && r.nextHop === hop),
    );
    device.routingTable = [...others, route];
    return this.createOutput([], device);
  }
}

const NO_USAGE = 'Error: Usage: no ip route <network> <mask> <next-hop>';

/** no ip route <network> <mask> <next-hop>: removes one static route. */
export class IosNoIpRouteCommand extends Command {
  readonly name = 'no ip route';
  readonly description = 'Remove static route (IOS syntax)';
  readonly purpose = 'remove-static-route';
  readonly vendor = 'cisco';
  readonly requiredView = ['system-view'];

  canHandle(context: CommandContext): boolean {
    const { args } = context;
    return (
      context.profile.id === 'cisco' &&
      args[0]?.toLowerCase() === 'no' &&
      args[1]?.toLowerCase() === 'ip' &&
      args[2]?.toLowerCase() === 'route'
    );
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    const { args } = context;
    if (args.length !== 6) return { valid: false, error: NO_USAGE };
    const [, , , net, mask, hop] = args;
    if (parseIpv4(net) === null || parseIpv4(hop) === null || prefixOf(mask) === null) {
      return { valid: false, error: NO_USAGE };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const [, , , net, mask, hop] = args;
    const prefix = prefixOf(mask);
    const before = device.routingTable ?? [];
    const after = before.filter(
      (route) =>
        !(route.proto === 'Static' && route.destination === net && route.mask === prefix && route.nextHop === hop),
    );
    if (after.length === before.length) return this.createError('The route does not exist.');
    device.routingTable = after;
    return this.createOutput(['Info: Succeeded.'], device);
  }
}
