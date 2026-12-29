/**
 * IP Helper Address Command - Configure DHCP relay helper address
 * Handles: ip helper-address <ip>
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { ipToInt } from '../pool/dhcpMath.js';
import { addHelperAddress, clearHelperAddresses, currentRelayIface } from './dhcpRelay.js';

export class IpHelperAddressCommand extends Command {
  readonly name = 'ip helper-address';
  readonly description = 'Configure DHCP relay helper address';
  readonly vendor = 'cisco';
  readonly requiredView = ['interface-view'];

  canHandle(context: CommandContext): boolean {
    const { args } = context;
    const offset = args[0]?.toLowerCase() === 'no' ? 1 : 0;
    return args[offset]?.toLowerCase() === 'ip' && args[offset + 1]?.toLowerCase() === 'helper-address';
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    if (context.args[0]?.toLowerCase() === 'no') {
      if (context.args[3] && ipToInt(context.args[3]) === null) {
        return { valid: false, error: 'Error: no ip helper-address [ip]' };
      }
      return { valid: true };
    }
    if (!context.args[2] || ipToInt(context.args[2]) === null) {
      return { valid: false, error: 'Error: ip helper-address <ip>' };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const target = currentRelayIface(context.device);
    if (!target) return this.createError('Interface not selected.');
    if (context.args[0]?.toLowerCase() === 'no') {
      clearHelperAddresses(context.device, target, context.args[3]);
      return this.createOutput([], context.device);
    }
    addHelperAddress(context.device, target, context.args[2]);
    return this.createOutput([], context.device);
  }
}
