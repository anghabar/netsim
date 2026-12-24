/**
 * DHCP enable command: `dhcp enable` (Huawei) or `service dhcp` (Cisco), and the undo forms.
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';

const ENABLE = ['dhcp enable', 'service dhcp'];
const DISABLE = ['undo dhcp enable', 'no service dhcp'];

export class DhcpEnableCommand extends Command {
  readonly name = 'dhcp enable';
  readonly description = 'Enable the DHCP server on the device';
  readonly requiredView = ['system-view'];

  canHandle(context: CommandContext): boolean {
    const cmd = context.normalizedCommand.toLowerCase();
    return ENABLE.includes(cmd) || DISABLE.includes(cmd);
  }

  execute(context: CommandContext): CommandResult {
    const { device } = context;
    const enable = ENABLE.includes(context.normalizedCommand.toLowerCase());
    device.dhcpEnabled = enable;
    device.dhcpPools = device.dhcpPools || [];
    return this.createOutput([enable ? 'Info: DHCP Enabled.' : 'Info: DHCP Disabled.'], device);
  }
}
