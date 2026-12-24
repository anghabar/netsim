/**
 * Pool gateway command: `gateway-list <ip>` (Huawei) or `default-router <ip>` (Cisco).
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { ipToInt } from './dhcpMath.js';
import { selectedPool, withPool } from './poolCommon.js';

export class PoolGatewayCommand extends Command {
  readonly name = 'gateway-list';
  readonly description = 'Default gateway handed out by the DHCP pool';
  readonly requiredView = ['pool-view'];

  canHandle(context: CommandContext): boolean {
    const first = context.args[0]?.toLowerCase();
    return context.device.cliState.view === 'pool-view' && (first === 'gateway-list' || first === 'default-router');
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const ip = context.args[1];
    if (!ip || ipToInt(ip) === null) {
      return { valid: false, error: 'Error: gateway-list <ip>' };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const pool = selectedPool(device);
    if (!pool) return this.createError('No pool selected.');

    const updated = withPool(device, pool.name, (p) => ({ ...p, gateway: args[1] }));
    return this.createOutput([`Info: Gateway set to ${args[1]}.`], updated);
  }
}
