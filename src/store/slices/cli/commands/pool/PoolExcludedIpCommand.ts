/**
 * Excluded addresses: `excluded-ip-address <start> [<end>]` inside a pool (Huawei), or
 * `ip dhcp excluded-address <start> [<end>]` in system-view (Cisco, applies to every pool).
 */

import { wrongViewError } from '../../../../../utils/viewText';
import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { parseRange } from './dhcpMath.js';
import { isPoolView, isSystemView, selectedPool, withPool } from './poolCommon.js';
import type { DhcpPool, NetworkDevice } from '../../../../../types/NetworkTypes.js';

const isCiscoForm = (context: CommandContext): boolean =>
  context.args[0]?.toLowerCase() === 'ip' && context.args[1]?.toLowerCase() === 'dhcp' && context.args[2]?.toLowerCase() === 'excluded-address';

export class PoolExcludedIpCommand extends Command {
  readonly name = 'excluded-ip-address';
  readonly description = 'Addresses the DHCP server never hands out';
  readonly requiredView = ['pool-view'];

  canHandle(context: CommandContext): boolean {
    if (isCiscoForm(context)) return true;
    return isPoolView(context) && context.args[0]?.toLowerCase() === 'excluded-ip-address';
  }

  private argsFrom(context: CommandContext): string[] {
    return context.args.slice(isCiscoForm(context) ? 3 : 1);
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    if (isCiscoForm(context) && !isSystemView(context) && !isPoolView(context)) {
      return { valid: false, error: wrongViewError(context.device, ['system-view', 'pool-view']) };
    }
    if (!parseRange(this.argsFrom(context))) {
      return { valid: false, error: 'Error: excluded-ip-address <start> [<end>]' };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device } = context;
    const spec = this.argsFrom(context).join(' ');
    const add = (pool: DhcpPool): DhcpPool => ({ ...pool, excluded: [...(pool.excluded ?? []), spec] });

    if (isCiscoForm(context) && !isPoolView(context)) {
      const updated: NetworkDevice = { ...device, dhcpPools: (device.dhcpPools ?? []).map(add) };
      return this.createOutput([`Info: Excluded ${spec}.`], updated);
    }
    const pool = selectedPool(device);
    if (!pool) return this.createError('No pool selected.');
    return this.createOutput([`Info: Excluded ${spec}.`], withPool(device, pool.name, add));
  }
}
