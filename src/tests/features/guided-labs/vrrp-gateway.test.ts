import { describe, expect, it } from 'vitest';
import { evaluateLab } from '../../../features/guided-labs/domain/criteria';
import { buildNetworkView } from '../../../features/guided-labs/domain/network';
import { buildLab, readLab, solve, typeCommands } from './fixtures';

const failedTasks = (result: ReturnType<typeof evaluateLab>): string[] =>
  result.tasks.filter((task) => !task.pass).map((task) => task.taskId);

describe('lab: vrrp-gateway', () => {
  const lab = readLab('vrrp-gateway');

  it('is unsolved at the start', () => {
    const built = buildLab(lab);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([
      'carry-vlans',
      'vlan-interfaces',
      'shared-gateway',
    ]);
  });

  it('passes once both switches share the gateway', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });

  it('still reaches the other host after the preferred switch loses its VLAN interfaces', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    await typeCommands(built, 'SW1', ['system-view', 'interface vlanif10', 'shutdown', 'quit', 'interface vlanif20', 'shutdown', 'return']);
    const view = buildNetworkView(built.devices, built.cables);
    const pc1 = built.devices.find((device) => device.hostname === 'PC1');
    if (!pc1) throw new Error('missing PC1');
    expect(view.ipReachable(pc1, '198.51.100.10')).toBe(true);
  });

  it('does not keep the gateway when the backup switch has no VRRP group', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    const sw2 = built.devices.find((device) => device.hostname === 'SW2');
    if (!sw2) throw new Error('missing SW2');
    for (const vlanif of sw2.vlanifs ?? []) vlanif.vrrp = [];
    await typeCommands(built, 'SW1', ['system-view', 'interface vlanif10', 'shutdown', 'quit', 'interface vlanif20', 'shutdown', 'return']);
    const view = buildNetworkView(built.devices, built.cables);
    const pc1 = built.devices.find((device) => device.hostname === 'PC1');
    if (!pc1) throw new Error('missing PC1');
    expect(view.ipReachable(pc1, '198.51.100.10')).toBe(false);
  });
});
