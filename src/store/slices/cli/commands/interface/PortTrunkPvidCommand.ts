/**
 * Port Trunk PVID Command - Set the native VLAN of a trunk
 * Handles: port trunk pvid vlan <id>, undo port trunk pvid vlan
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';

export class PortTrunkPvidCommand extends Command {
  readonly name = 'port trunk pvid vlan';
  readonly description = 'Set the native VLAN of a trunk port';
  readonly requiredView = ['interface-view'];

  canHandle(context: CommandContext): boolean {
    const { args } = context;
    const offset = args[0]?.toLowerCase() === 'undo' ? 1 : 0;
    return (
      args[offset]?.toLowerCase() === 'port' &&
      args[offset + 1]?.toLowerCase() === 'trunk' &&
      args[offset + 2]?.toLowerCase() === 'pvid' &&
      args[offset + 3]?.toLowerCase() === 'vlan'
    );
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    if (context.args[0]?.toLowerCase() === 'undo') return { valid: true };
    const vlanId = Number.parseInt(context.args[4], 10);
    if (Number.isNaN(vlanId) || vlanId < 1 || vlanId > 4094) {
      return { valid: false, error: 'Error: port trunk pvid vlan <id>' };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const ifaceId = device.cliState.currentInterfaceId;
    const undo = args[0]?.toLowerCase() === 'undo';
    const vlanId = undo ? 1 : Number.parseInt(args[4], 10);

    if (!ifaceId) return this.createError('Interface not selected.');
    if (ifaceId.startsWith('vlanif') || ifaceId.startsWith('eth-trunk')) {
      return this.createError('Command not applicable to this interface type.');
    }

    const pIdx = device.ports.findIndex((p) => p.id === ifaceId);
    if (pIdx === -1) return this.createError('Interface not selected.');

    const port = device.ports[pIdx];
    if (port.config.mode !== 'trunk' && port.config.mode !== 'hybrid') {
      return this.createError('Error: the port is not a trunk.');
    }
    if (vlanId !== 1 && !device.vlans.includes(vlanId)) {
      return this.createError('VLAN not found.');
    }

    port.config.nativeVlan = vlanId;
    return this.createOutput([], device);
  }
}
