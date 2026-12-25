import { describe, expect, it } from 'vitest';
import { evaluateLab } from '../../../features/guided-labs/domain/criteria';
import { buildNetworkView } from '../../../features/guided-labs/domain/network';
import { buildLab, readLab, solve, typeCommands } from './fixtures';

const failedTasks = (result: ReturnType<typeof evaluateLab>): string[] =>
  result.tasks.filter((task) => !task.pass).map((task) => task.taskId);

const deviceNamed = (built: ReturnType<typeof buildLab>, hostname: string) => {
  const device = built.devices.find((item) => item.hostname === hostname);
  if (!device) throw new Error(`missing ${hostname}`);
  return device;
};

const shareGateway = async (built: ReturnType<typeof buildLab>): Promise<void> => {
  await typeCommands(built, 'SW3', [
    'system-view',
    'vlan batch 10 20',
    'interface GE0/0/1',
    'port link-type access',
    'port default vlan 10',
    'quit',
    'interface GE0/0/2',
    'port link-type access',
    'port default vlan 20',
    'quit',
    'interface GE0/0/23',
    'port link-type trunk',
    'port trunk allow-pass vlan 10 20',
    'quit',
    'interface GE0/0/24',
    'port link-type trunk',
    'port trunk allow-pass vlan 10 20',
    'return',
  ]);
  await typeCommands(built, 'SW1', [
    'system-view',
    'vlan batch 10 20',
    'interface GE0/0/1',
    'port link-type trunk',
    'port trunk allow-pass vlan 10 20',
    'quit',
    'interface vlanif10',
    'ip address 192.0.2.2 24',
    'vrrp vrid 1 virtual-ip 192.0.2.1',
    'vrrp vrid 1 priority 120',
    'quit',
    'interface vlanif20',
    'ip address 198.51.100.2 24',
    'vrrp vrid 1 virtual-ip 198.51.100.1',
    'vrrp vrid 1 priority 120',
    'return',
  ]);
  await typeCommands(built, 'SW2', [
    'system-view',
    'vlan batch 10 20',
    'interface GE0/0/1',
    'port link-type trunk',
    'port trunk allow-pass vlan 10 20',
    'quit',
    'interface vlanif10',
    'ip address 192.0.2.3 24',
    'vrrp vrid 1 virtual-ip 192.0.2.1',
    'quit',
    'interface vlanif20',
    'ip address 198.51.100.3 24',
    'vrrp vrid 1 virtual-ip 198.51.100.1',
    'return',
  ]);
};

describe('lab: vrrp-gateway', () => {
  const lab = readLab('vrrp-gateway');

  it('is unsolved at the start', () => {
    const built = buildLab(lab);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([
      'carry-vlans',
      'vlan-interfaces',
      'shared-gateway',
      'backup-answers',
    ]);
  });

  it('does not pass the shared gateway with VRRP on one switch only', async () => {
    const built = buildLab(lab);
    await shareGateway(built);
    const sw2 = deviceNamed(built, 'SW2');
    for (const vlanif of sw2.vlanifs ?? []) vlanif.vrrp = [];
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toContain('shared-gateway');
  });

  it('shares the gateway while the preferred switch is still in the path', async () => {
    const built = buildLab(lab);
    await shareGateway(built);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['backup-answers']);
  });

  it('passes once the backup answers after the preferred switch is taken out', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });

  it('still reaches the other host after the preferred switch loses its VLAN interfaces', async () => {
    const built = buildLab(lab);
    await shareGateway(built);
    await typeCommands(built, 'SW1', ['system-view', 'interface vlanif10', 'shutdown', 'quit', 'interface vlanif20', 'shutdown', 'return']);
    const view = buildNetworkView(built.devices, built.cables);
    const pc1 = deviceNamed(built, 'PC1');
    expect(view.ipReachable(pc1, '198.51.100.10')).toBe(true);
  });

  it('still reaches the other host after the trunk to the preferred switch is cut', async () => {
    const built = buildLab(lab);
    await shareGateway(built);
    await typeCommands(built, 'SW1', ['system-view', 'interface GE0/0/1', 'shutdown', 'return']);
    const view = buildNetworkView(built.devices, built.cables);
    const pc1 = deviceNamed(built, 'PC1');
    expect(view.ipReachable(pc1, '192.0.2.1')).toBe(true);
    expect(view.ipReachable(pc1, '198.51.100.10')).toBe(true);
  });

  it('lets each switch own only the virtual address of the group it masters', async () => {
    const built = buildLab(lab);
    await shareGateway(built);
    await typeCommands(built, 'SW1', ['system-view', 'interface vlanif10', 'vrrp vrid 2 virtual-ip 192.0.2.254', 'return']);
    await typeCommands(built, 'SW2', [
      'system-view',
      'interface vlanif10',
      'vrrp vrid 2 virtual-ip 192.0.2.254',
      'vrrp vrid 2 priority 120',
      'return',
    ]);
    const view = buildNetworkView(built.devices, built.cables);
    const sw1Hops = view.connectedRoutes(deviceNamed(built, 'SW1')).map((route) => route.nextHop);
    const sw2Hops = view.connectedRoutes(deviceNamed(built, 'SW2')).map((route) => route.nextHop);
    expect(sw1Hops).toContain('192.0.2.1');
    expect(sw1Hops).not.toContain('192.0.2.254');
    expect(sw2Hops).toContain('192.0.2.254');
    expect(sw2Hops).not.toContain('192.0.2.1');
  });

  it('does not keep the gateway when the backup switch has no VRRP group', async () => {
    const built = buildLab(lab);
    await shareGateway(built);
    const sw2 = deviceNamed(built, 'SW2');
    for (const vlanif of sw2.vlanifs ?? []) vlanif.vrrp = [];
    await typeCommands(built, 'SW1', ['system-view', 'interface vlanif10', 'shutdown', 'quit', 'interface vlanif20', 'shutdown', 'return']);
    const view = buildNetworkView(built.devices, built.cables);
    const pc1 = deviceNamed(built, 'PC1');
    expect(view.ipReachable(pc1, '198.51.100.10')).toBe(false);
  });
});
