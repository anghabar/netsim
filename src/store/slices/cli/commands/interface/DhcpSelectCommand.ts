/**
 * DHCP select command: `dhcp select relay|global|interface` on a VLAN interface
 * or a routed port. Relay lets a client in this network ask a server elsewhere.
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { clearRelayServers, currentRelayIface, setDhcpSelect } from './dhcpRelay.js';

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
    const offset = args[0]?.toLowerCase() === 'undo' ? 1 : 0;
    return args[offset]?.toLowerCase() === 'dhcp' && args[offset + 1]?.toLowerCase() === 'select';
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    if (context.args[0]?.toLowerCase() === 'undo') return { valid: true };
    if (!isMode(context.args[2]?.toLowerCase())) {
      return { valid: false, error: 'Error: dhcp select relay|global|interface' };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const target = currentRelayIface(context.device);
    if (!target) return this.createError('Interface not selected.');
    if (context.args[0]?.toLowerCase() === 'undo') {
      setDhcpSelect(context.device, target, undefined);
      clearRelayServers(context.device, target);
      return this.createOutput([], context.device);
    }
    const mode = context.args[2].toLowerCase() as DhcpSelect;
    setDhcpSelect(context.device, target, mode);
    return this.createOutput([], context.device);
  }
}
