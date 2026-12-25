/**
 * IP pool command: `ip pool <name>` (Huawei) or `ip dhcp pool <name>` (Cisco). Enters pool-view.
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { isIosStyle } from '../../../../../utils/viewText';

const poolNameOf = (args: string[]): string | undefined => {
  if (args[0]?.toLowerCase() !== 'ip') return undefined;
  if (args[1]?.toLowerCase() === 'pool') return args[2];
  if (args[1]?.toLowerCase() === 'dhcp' && args[2]?.toLowerCase() === 'pool') return args[3];
  return undefined;
};

export class IpPoolCommand extends Command {
  readonly name = 'ip pool';
  readonly description = 'Create or enter a DHCP pool';
  readonly requiredView = ['system-view'];

  canHandle(context: CommandContext): boolean {
    const first = context.args[0]?.toLowerCase();
    const second = context.args[1]?.toLowerCase();
    const third = context.args[2]?.toLowerCase();
    return first === 'ip' && (second === 'pool' || (second === 'dhcp' && third === 'pool'));
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    if (!poolNameOf(context.args)) {
      return { valid: false, error: 'Error: ip pool <name>' };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, utils } = context;
    const poolName = poolNameOf(context.args) as string;
    device.dhcpPools = device.dhcpPools || [];
    if (!device.dhcpPools.some((p) => p.name === poolName)) {
      device.dhcpPools.push({
        id: utils.generateUUID(),
        name: poolName,
        network: '',
        mask: 0,
        gateway: '',
        dns: '',
        usedIps: [],
        excluded: [],
        staticBindings: [],
        leaseSeconds: 86400,
        leases: [],
      });
    }
    device.cliState.view = 'pool-view';
    device.cliState.currentPoolName = poolName;
    // A Cisco style console says nothing here: its prompt changes to (config-dhcp)#.
    return this.createOutput(isIosStyle(device) ? [] : [`Info: Enter IP pool view (${poolName}).`], device);
  }
}
