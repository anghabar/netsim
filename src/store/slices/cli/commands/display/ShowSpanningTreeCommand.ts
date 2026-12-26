/**
 * Show spanning tree: the Cisco wording of the same port roles as display stp.
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import {
  ciscoMac,
  ciscoPortCost,
  ciscoPortName,
  ciscoTableLine,
  spanningTreeView,
  stpPortView,
} from '../../stpPortView.js';

const VLAN_FORM = /^show spanning-tree(?: vlan (\d+))?$/;

export class ShowSpanningTreeCommand extends Command {
  readonly name = 'show spanning-tree';
  readonly description = 'Display spanning tree port roles and states';
  readonly vendor = 'cisco';
  readonly aliases = ['show spanning-tree brief'];

  canHandle(context: CommandContext): boolean {
    const cmd = context.normalizedCommand.toLowerCase();
    return cmd === 'show spanning-tree brief' || VLAN_FORM.test(cmd);
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const match = VLAN_FORM.exec(context.normalizedCommand.toLowerCase());
    if (!match) return { valid: true };
    if (match[1] === undefined) return { valid: true };
    const vlan = Number(match[1]);
    if (!Number.isInteger(vlan) || vlan < 1 || vlan > 4094) {
      return { valid: false, error: 'Error: VLAN must be 1 to 4094.' };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, devices, cables } = context;
    const view = spanningTreeView(devices, cables);
    const output: string[] = [];
    const match = VLAN_FORM.exec(context.normalizedCommand.toLowerCase());
    const vlan = match?.[1] ? Number(match[1]) : 1;

    if (device.stpEnabled !== true) {
      output.push('Spanning tree is disabled.');
      return this.createOutput(output, device);
    }

    const rootName = view.stpRoots[0];
    const root = devices.find((item) => item.hostname === rootName) ?? device;
    const priority = device.stpPriority ?? 32768;
    const rootPriority = root.stpPriority ?? 32768;
    output.push(`VLAN${String(vlan).padStart(4, '0')}`);
    output.push('  Spanning tree enabled protocol ieee');
    output.push(`  Root ID    Priority    ${rootPriority + vlan}`);
    output.push(`             Address     ${ciscoMac(root.macAddress)}`);
    if (root.id === device.id) {
      output.push('             This bridge is the root');
    } else {
      const rootPort = device.ports.find((port) => view.stpPort(device, port)?.role === 'root');
      const cost = rootPort ? ciscoPortCost(rootPort) : 0;
      output.push(`             Cost        ${cost}`);
      if (rootPort) {
        output.push(`             Port        ${ciscoPortName(rootPort.name)}`);
      }
    }
    output.push(`  Bridge ID  Priority    ${priority + vlan}`);
    output.push(`             Address     ${ciscoMac(device.macAddress)}`);
    output.push('');
    output.push('Interface           Role Sts Cost      Prio.Nbr Type');
    output.push('------------------- ---- --- --------- -------- ----');
    device.ports.forEach((p) => {
      if (!view.linkUp(p)) return;
      output.push(ciscoTableLine(device, p, stpPortView(view, device, p)));
    });

    return this.createOutput(output, device);
  }
}
