/**
 * IP Route Static Command - Configure static route
 * Handles: ip route-static <dest> <mask> <nexthop> [preference <1-255>]
 * The preference (administrative distance) defaults to 60, as in Huawei VRP.
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { VRP_STATIC_PREFERENCE } from '../../../../../utils/routing/preference.js';

const PREFERENCE_USAGE = 'Error: Usage ip route-static <dest> <mask> <nexthop> [preference <1-255>]';

/** The preference typed after the next hop, or null when the command has none. */
const typedPreference = (args: string[]): number | null => {
  if (args.length < 7 || args[5]?.toLowerCase() !== 'preference') return null;
  return Number(args[6]);
};

export class IpRouteStaticCommand extends Command {
  readonly name = 'ip route-static';
  readonly description = 'Configure static route';
  readonly purpose = 'static-route';
  readonly requiredView = ['system-view'];

  canHandle(context: CommandContext): boolean {
    const { args } = context;
    return args[0]?.toLowerCase() === 'ip' && args[1]?.toLowerCase() === 'route-static';
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) {
      return viewCheck;
    }

    if (context.args.length < 5) {
      return { valid: false, error: 'Error: Usage ip route-static <dest> <mask> <nexthop>' };
    }

    if (context.args.length > 5) {
      const pref = typedPreference(context.args);
      if (context.args.length !== 7 || pref === null || !Number.isInteger(pref) || pref < 1 || pref > 255) {
        return { valid: false, error: PREFERENCE_USAGE };
      }
    }

    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const output: string[] = [];

    const dest = args[2];
    const mask = Number.parseInt(args[3], 10);
    const nextHop = args[4];
    const pre = typedPreference(args) ?? VRP_STATIC_PREFERENCE;

    const route = {
      destination: dest,
      mask: Number.isNaN(mask) ? 24 : mask,
      proto: 'Static' as const,
      pre,
      cost: 0,
      nextHop,
      interface: ''
    };

    device.routingTable = [...(device.routingTable || []), route];
    output.push('Info: Succeeded.');

    return this.createOutput(output, device);
  }
}
