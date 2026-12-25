/**
 * DHCP select command: `dhcp select relay|global|interface` on a VLAN interface
 * or a routed port. Relay lets a client in this network ask a server elsewhere.
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { currentRelayIface, setDhcpSelect } from './dhcpRelay.js';

const MODES = ['relay', 'global', 'interface'] as const;
type DhcpSelect = (typeof MODES)[number];

const isMode = (value: string | undefined): value is DhcpSelect =>
  value !== undefined && (MODES as readonly string[]).includes(value);

export class DhcpSelectCommand extends Command {
  readonly name = 'dhcp select';
  readonly description = 'Choose how this interface uses DHCP';
  readonly vendor = 'huawei';
  readonly requiredView = ['interface-view'];

  canHandle(context: CommandContext): boolean {
    const { args } = context;
    return args[0]?.toLowerCase() === 'dhcp' && args[1]?.toLowerCase() === 'select';
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    if (!isMode(context.args[2]?.toLowerCase())) {
      return { valid: false, error: 'Error: dhcp select relay|global|interface' };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const mode = context.args[2].toLowerCase() as DhcpSelect;
    const target = currentRelayIface(context.device);
    if (!target) return this.createError('Interface not selected.');
    setDhcpSelect(context.device, target, mode);
    return this.createOutput([], context.device);
  }
}
