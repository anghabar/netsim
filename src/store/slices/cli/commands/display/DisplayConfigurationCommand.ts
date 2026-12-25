/**
 * Display Current-Configuration - what is configured on the device
 * Handles: display current-configuration, dis cu (and show running-config through the Cisco aliases)
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { formatCiscoRunningConfig, formatHuaweiConfig } from '../../formatters.js';
import { dhcpConfigLines } from '../pool/dhcpConfig';

export class DisplayConfigurationCommand extends Command {
  readonly name = 'display current-configuration';
  readonly description = 'Display the current configuration';
  readonly purpose = 'running-config';

  canHandle(context: CommandContext): boolean {
    const cmd = context.normalizedCommand.toLowerCase();
    return cmd === 'display current-configuration' || cmd === 'show run';
  }

  execute(context: CommandContext): CommandResult {
    const { device, profile } = context;
    const output = profile.id === 'cisco'
      ? [...formatCiscoRunningConfig(device), ...dhcpConfigLines(device)]
      : [...formatHuaweiConfig(device), ...dhcpConfigLines(device), 'return'];
    return this.createOutput(output, device);
  }
}
