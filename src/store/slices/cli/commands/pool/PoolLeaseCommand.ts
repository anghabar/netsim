/**
 * Lease time: `lease day <days>` (Huawei) or `lease <days>` (Cisco), inside a pool.
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { isPoolView, selectedPool, withPool } from './poolCommon.js';

const daysFrom = (args: string[]): number | null => {
  const value = args[args.length - 1];
  if (!value || !/^\d+$/.test(value)) return null;
  const days = Number(value);
  return days >= 1 ? days : null;
};

export class PoolLeaseCommand extends Command {
  readonly name = 'lease';
  readonly description = 'Lease time for the DHCP pool, in days';
  readonly requiredView = ['pool-view'];

  canHandle(context: CommandContext): boolean {
    return isPoolView(context) && context.args[0]?.toLowerCase() === 'lease';
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    if (daysFrom(context.args) === null) {
      return { valid: false, error: 'Error: lease day <days>' };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device } = context;
    const pool = selectedPool(device);
    if (!pool) return this.createError('No pool selected.');
    const days = daysFrom(context.args) ?? 1;
    const updated = withPool(device, pool.name, (p) => ({ ...p, leaseSeconds: days * 86400 }));
    return this.createOutput([`Info: Lease time set to ${days} day(s).`], updated);
  }
}
