/**
 * DHCP relay server: `dhcp relay server-ip <ip>` on an interface in relay mode.
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { ipToInt } from '../pool/dhcpMath.js';
import { addRelayServer, currentRelayIface, dhcpSelectOf } from './dhcpRelay.js';

export class DhcpRelayServerIpCommand extends Command {
  readonly name = 'dhcp relay server-ip';
  readonly description = 'Send DHCP requests of this interface to a server';
  readonly vendor = 'huawei';
  readonly requiredView = ['interface-view'];

  canHandle(context: CommandContext): boolean {
    const { args } = context;
    return (
      args[0]?.toLowerCase() === 'dhcp' &&
      args[1]?.toLowerCase() === 'relay' &&
      args[2]?.toLowerCase() === 'server-ip'
    );
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    if (!context.args[3] || ipToInt(context.args[3]) === null) {
      return { valid: false, error: 'Error: dhcp relay server-ip <ip>' };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const target = currentRelayIface(context.device);
    if (!target) return this.createError('Interface not selected.');
    if (dhcpSelectOf(context.device, target) !== 'relay') {
      return this.createError('Error: dhcp select relay is not set on this interface.');
    }
    addRelayServer(context.device, target, context.args[3]);
    return this.createOutput([], context.device);
  }
}
