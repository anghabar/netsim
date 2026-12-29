/**
 * VRRP Command - Configure Virtual Router Redundancy Protocol on VLANIF
 * Handles the VRP forms: vrrp vrid <id> virtual-ip <ip>, vrrp vrid <id> priority <prio>,
 *          vrrp vrid <id> timer advertise <sec>, vrrp vrid <id> preempt-mode [timer delay <sec>|disable]
 *          undo vrrp vrid <id>, undo vrrp vrid <id> virtual-ip <ip>
 * A Cisco console keeps the form without "vrid", which VRP does not have.
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { VrrpGroup } from '../../../../../types/NetworkTypes.js';
import { validateIpAddress } from '../../validators/commandValidator.js';

const USAGE = 'vrrp vrid <id>';
const UNDO_USAGE = 'undo vrrp vrid <id> [virtual-ip <ip>]';

const isUndo = (context: CommandContext): boolean => context.args[0]?.toLowerCase() === 'undo';

/** The words as `vrrp <id> ...`, or null when a VRP console is given no "vrid". */
function groupWords(context: CommandContext): string[] | null {
  const { device } = context;
  const args = isUndo(context) ? context.args.slice(1) : context.args;
  if (device.vendor === 'Cisco') return args;
  return args[1]?.toLowerCase() === 'vrid' ? [args[0], ...args.slice(2)] : null;
}

export class VrrpCommand extends Command {
  readonly name = 'vrrp';
  readonly description = 'Configure VRRP on VLANIF interface: vrrp vrid <id>';
  readonly requiredView = ['interface-view'];

  canHandle(context: CommandContext): boolean {
    const offset = isUndo(context) ? 1 : 0;
    return context.args[offset]?.toLowerCase() === 'vrrp';
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) {
      return viewCheck;
    }

    const ifaceId = context.device.cliState.currentInterfaceId;
    if (!ifaceId?.startsWith('vlanif')) {
      return { valid: false, error: 'Error: VRRP can only be configured on VLANIF interfaces.' };
    }

    const args = groupWords(context);
    if (!args?.[1]) {
      return { valid: false, error: isUndo(context) ? `Error: ${UNDO_USAGE}` : `Error: ${USAGE} <command>` };
    }

    const groupId = Number.parseInt(args[1], 10);
    if (Number.isNaN(groupId) || groupId < 1 || groupId > 255) {
      return { valid: false, error: 'Error: Invalid VRRP group ID.' };
    }

    if (isUndo(context) && args.length > 2) {
      if (args[2].toLowerCase() !== 'virtual-ip' || !args[3]) {
        return { valid: false, error: `Error: ${UNDO_USAGE}` };
      }
      const ipCheck = validateIpAddress(args[3]);
      if (!ipCheck.valid) {
        return { valid: false, error: ipCheck.error || `Error: ${UNDO_USAGE}` };
      }
    }

    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device } = context;
    const args = groupWords(context) ?? [];
    const output: string[] = [];
    const ifaceId = device.cliState.currentInterfaceId;
    const groupId = Number.parseInt(args[1], 10);
    const subCmd = args[2]?.toLowerCase();

    device.vlanifs = device.vlanifs || [];
    const idx = device.vlanifs.findIndex(v => v.id === ifaceId);

    if (idx === -1) {
      return this.createError('Interface not selected.');
    }

    if (isUndo(context)) {
      return this.undoGroup(device, idx, groupId, args, output);
    }

    // Initialize VRRP array if needed
    device.vlanifs[idx].vrrp = device.vlanifs[idx].vrrp || [];

    switch (subCmd) {
      case 'virtual-ip':
        return this.handleVirtualIp(device, idx, groupId, args, output);

      case 'priority':
        return this.handlePriority(device, idx, groupId, args, output);

      case 'timer':
        return this.handleTimer(device, idx, groupId, args, output);

      case 'preempt-mode':
        return this.handlePreemptMode(device, idx, groupId, args, output);

      default:
        return this.createError(`${USAGE} virtual-ip <ip> | priority <n> | timer advertise <sec> | preempt-mode [timer delay <sec>|disable]`);
    }
  }

  private getOrCreateGroup(device: CommandContext['device'], idx: number, groupId: number): VrrpGroup {
    const groupKey = groupId.toString();
    let grp = device.vlanifs![idx].vrrp!.find((g: VrrpGroup) => g.id === groupKey);
    if (!grp) {
      grp = {
        id: groupKey,
        virtualIp: '',
        priority: 100,
        state: 'BACKUP',
        advertiseInterval: 1,
        preemptMode: true,
        preemptDelay: 0
      };
      device.vlanifs![idx].vrrp!.push(grp);
    }
    return grp;
  }

  /**
   * `undo vrrp vrid <id>` removes the group. `undo vrrp vrid <id> virtual-ip <ip>` removes
   * that address, and a group has one address, so the group goes with it. Another address
   * leaves the group as it is.
   */
  private undoGroup(
    device: CommandContext['device'],
    idx: number,
    groupId: number,
    args: string[],
    output: string[]
  ): CommandResult {
    const key = groupId.toString();
    const address = args[2]?.toLowerCase() === 'virtual-ip' ? args[3] : undefined;
    device.vlanifs![idx].vrrp = (device.vlanifs![idx].vrrp ?? []).filter(
      (group: VrrpGroup) => group.id !== key || (address !== undefined && group.virtualIp !== address)
    );
    return this.createOutput(output, device);
  }

  private handleVirtualIp(
    device: CommandContext['device'],
    idx: number,
    groupId: number,
    args: string[],
    output: string[]
  ): CommandResult {
    if (!args[3]) {
      return this.createError(`${USAGE} virtual-ip <ip>`);
    }
    const ipCheck = validateIpAddress(args[3]);
    if (!ipCheck.valid) {
      return this.createError(ipCheck.error || `${USAGE} virtual-ip <ip>`);
    }

    const grp = this.getOrCreateGroup(device, idx, groupId);
    grp.virtualIp = args[3];
    output.push(`Info: VRRP ${groupId} virtual-ip ${args[3]} set.`);

    return this.createOutput(output, device);
  }

  private handlePriority(
    device: CommandContext['device'],
    idx: number,
    groupId: number,
    args: string[],
    output: string[]
  ): CommandResult {
    const prio = Number.parseInt(args[3], 10);
    if (Number.isNaN(prio)) {
      return this.createError('Error: Invalid VRRP priority.');
    }

    if (prio < 1 || prio > 254) {
      return this.createError('Error: Invalid VRRP priority.');
    }

    const grp = this.getOrCreateGroup(device, idx, groupId);
    grp.priority = prio;
    output.push(`Info: VRRP ${groupId} priority ${prio}.`);

    return this.createOutput(output, device);
  }

  private handleTimer(
    device: CommandContext['device'],
    idx: number,
    groupId: number,
    args: string[],
    output: string[]
  ): CommandResult {
    if (args[3]?.toLowerCase() !== 'advertise' || !args[4]) {
      return this.createError(`${USAGE} timer advertise <sec>`);
    }

    const interval = Number.parseInt(args[4], 10);
    if (Number.isNaN(interval) || interval <= 0) {
      return this.createError(`${USAGE} timer advertise <sec>`);
    }

    const grp = this.getOrCreateGroup(device, idx, groupId);
    grp.advertiseInterval = interval;
    output.push(`Info: VRRP ${groupId} advertise-interval ${interval}s.`);

    return this.createOutput(output, device);
  }

  private handlePreemptMode(
    device: CommandContext['device'],
    idx: number,
    groupId: number,
    args: string[],
    output: string[]
  ): CommandResult {
    const grp = this.getOrCreateGroup(device, idx, groupId);

    // vrrp <id> preempt-mode disable
    if (args[3]?.toLowerCase() === 'disable') {
      grp.preemptMode = false;
      grp.preemptDelay = 0;
      output.push(`Info: VRRP ${groupId} preempt-mode disabled.`);
      return this.createOutput(output, device);
    }

    // vrrp <id> preempt-mode timer delay <sec>
    if (args[3]?.toLowerCase() === 'timer' && args[4]?.toLowerCase() === 'delay' && args[5]) {
      const delay = Number.parseInt(args[5], 10);
      if (Number.isNaN(delay) || delay < 0) {
        return this.createError(`${USAGE} preempt-mode timer delay <sec>`);
      }
      grp.preemptDelay = delay;
      if (grp.preemptMode === false) grp.preemptMode = true;
      output.push(`Info: VRRP ${groupId} preempt-mode timer delay ${delay}s.`);
      return this.createOutput(output, device);
    }

    // vrrp <id> preempt-mode (enable)
    grp.preemptMode = true;
    output.push(`Info: VRRP ${groupId} preempt-mode enabled.`);
    return this.createOutput(output, device);
  }
}
