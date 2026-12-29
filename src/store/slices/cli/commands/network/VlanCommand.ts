/**
 * VLAN Command - VLAN configuration
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { validateVlanId, validateCliView } from '../../validators/index.js';
import { setVlanName } from '../../vlanNames.js';

export class VlanCommand extends Command {
  readonly name = 'vlan';
  readonly description = 'Configure VLANs';
  readonly requiredView = ['system-view'];
  readonly vendor = null; // Support both Huawei and Cisco

  canHandle(context: CommandContext): boolean {
    return context.args[0]?.toLowerCase() === 'vlan';
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = validateCliView(context.device, this.requiredView!);
    if (!viewCheck.valid) {
      return viewCheck;
    }

    const { args, profile } = context;

    if (args.length < 2) {
      return { valid: false, error: 'VLAN command requires VLAN ID or subcommand' };
    }

    // Huawei: vlan batch <vlan-ids>
    if (profile.id === 'huawei') {
      const subCmd = args[1]?.toLowerCase();
      if (subCmd === 'batch') {
        if (args.length < 3) {
          return { valid: false, error: 'vlan batch requires VLAN IDs' };
        }
        // Validate all VLAN IDs
        for (let i = 2; i < args.length; i++) {
          const vlanId = parseInt(args[i], 10);
          const vlanCheck = validateVlanId(vlanId);
          if (!vlanCheck.valid) {
            return { valid: false, error: `Invalid VLAN ID ${args[i]}: ${vlanCheck.error}` };
          }
        }
      } else {
        const vlanCheck = validateVlanId(Number(args[1]));
        if (!vlanCheck.valid) {
          return { valid: false, error: 'Usage: vlan <id> or vlan batch <id> <id>' };
        }
      }
    }
    // Cisco: vlan <id> (enters vlan config mode)
    else if (profile.id === 'cisco') {
      const vlanId = parseInt(args[1], 10);
      const vlanCheck = validateVlanId(vlanId);
      if (!vlanCheck.valid) {
        return { valid: false, error: `Invalid VLAN ID ${args[1]}: ${vlanCheck.error}` };
      }
    }

    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args, profile } = context;
    const output: string[] = [];

    if (profile.id === 'huawei') {
      // Huawei: vlan batch <vlan-ids>
      const subCmd = args[1]?.toLowerCase();
      if (subCmd === 'batch') {
        const newVlans = args.slice(2).map(v => parseInt(v, 10)).filter(v => !isNaN(v));
        device.vlans = [...new Set([...device.vlans, ...newVlans])].sort((a, b) => a - b);
        output.push(`Info: VLANs created: ${newVlans.join(', ')}.`);
        return this.createOutput(output, device);
      }
      const vlanId = Number(args[1]);
      device.vlans = [...new Set([...device.vlans, vlanId])].sort((a, b) => a - b);
      output.push(`Info: VLAN ${vlanId} created.`);
      // Like a Huawei switch, `vlan <id>` enters VLAN view, where `description` names the VLAN.
      device.cliState.view = 'vlan-view';
      device.cliState.currentVlanId = vlanId;
      return this.createOutput(output, device);
    }
    else if (profile.id === 'cisco') {
      // Cisco: vlan <id> - create the VLAN if it is missing; an accepted command prints nothing
      const vlanId = parseInt(args[1], 10);
      if (!device.vlans.includes(vlanId)) {
        device.vlans = [...device.vlans, vlanId].sort((a, b) => a - b);
      }
      return this.createOutput(output, device);
    }

    return this.createError('Unknown VLAN command format');
  }
}

/** undo vlan <id> (Huawei): deletes a VLAN; the ports that used it go back to VLAN 1. */
export class HuaweiUndoVlanCommand extends Command {
  readonly name = 'undo vlan';
  readonly description = 'Delete a VLAN';
  readonly vendor = 'huawei';
  readonly requiredView = ['system-view'];

  canHandle(context: CommandContext): boolean {
    return context.args[0]?.toLowerCase() === 'undo' && context.args[1]?.toLowerCase() === 'vlan';
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    if (context.args.length !== 3 || !/^\d+$/.test(context.args[2] ?? '')) {
      return { valid: false, error: 'Error: undo vlan <vlan-id>' };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const id = Number(args[2]);
    if (id === 1) return this.createError('Error: VLAN 1 cannot be deleted.');
    if (!device.vlans.includes(id)) return this.createError(`Error: VLAN ${id} does not exist.`);
    device.vlans = device.vlans.filter((vlan) => vlan !== id);
    device.vlanNames = (device.vlanNames ?? []).filter((entry) => entry.id !== id);
    for (const port of device.ports) {
      if (port.config.vlan === id) port.config.vlan = 1;
      if (port.config.nativeVlan === id) port.config.nativeVlan = 1;
      if (port.config.allowedVlans?.includes(id)) {
        port.config.allowedVlans = port.config.allowedVlans.filter((vlan) => vlan !== id);
      }
    }
    return this.createOutput([], device);
  }
}

/** description <text> in VLAN view (Huawei): names the VLAN being configured. */
export class HuaweiVlanDescriptionCommand extends Command {
  readonly name = 'vlan description';
  readonly description = 'Describe the VLAN being configured';
  readonly vendor = 'huawei';
  readonly requiredView = ['vlan-view'];

  canHandle(context: CommandContext): boolean {
    return context.args[0]?.toLowerCase() === 'description' && context.device.cliState.view === 'vlan-view';
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    const text = context.args.slice(1).join(' ');
    if (text === '' || text.length > 80) return { valid: false, error: 'Error: description <text>, up to 80 characters.' };
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const vlanId = device.cliState.currentVlanId;
    if (vlanId === undefined || vlanId === null) return this.createError('Error: no VLAN selected.');
    setVlanName(device, vlanId, args.slice(1).join(' '));
    return this.createOutput([], device);
  }
}
