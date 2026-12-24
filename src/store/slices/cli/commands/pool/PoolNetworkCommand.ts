/**
 * Pool network command: `network <ip> mask <mask>` (Huawei) or `network <ip> <mask>` (Cisco).
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { ipToInt, maskToCidr } from './dhcpMath.js';
import { isPoolView, selectedPool, withPool } from './poolCommon.js';

export class PoolNetworkCommand extends Command {
  readonly name = 'network';
  readonly description = 'Configure network for DHCP pool';
  readonly requiredView = ['pool-view'];

  canHandle(context: CommandContext): boolean {
    return isPoolView(context) && context.args[0]?.toLowerCase() === 'network';
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const { args } = context;
    const maskArg = args[2]?.toLowerCase() === 'mask' ? args[3] : args[2];
    if (!args[1] || !maskArg) {
      return { valid: false, error: 'Error: network <ip> mask <mask>' };
    }
    if (ipToInt(args[1]) === null) {
      return { valid: false, error: `Error: Invalid network address '${args[1]}'` };
    }
    if (maskToCidr(maskArg) === null) {
      return { valid: false, error: `Error: Invalid mask '${maskArg}'` };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const pool = selectedPool(device);
    if (!pool) return this.createError('No pool selected.');

    const cidr = maskToCidr(args[2]?.toLowerCase() === 'mask' ? args[3] : args[2]) ?? 24;
    const updated = withPool(device, pool.name, (p) => ({ ...p, network: args[1], mask: cidr }));
    return this.createOutput([`Info: Pool network set to ${args[1]}/${cidr}.`], updated);
  }
}
