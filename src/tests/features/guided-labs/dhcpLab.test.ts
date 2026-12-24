import { describe, expect, it } from 'vitest';
import { evaluateLab } from '../../../features/guided-labs/domain/criteria';
import { buildLab, readLab, solve, typeCommands } from './fixtures';

const failedTasks = (result: ReturnType<typeof evaluateLab>): string[] =>
  result.tasks.filter((t) => !t.pass).map((t) => t.taskId);

describe('lab: give addresses with DHCP', () => {
  const lab = readLab('dhcp-basics');

  it('is unsolved at the start: the PCs have no address and no server runs', () => {
    const built = buildLab(lab);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['serve-addresses', 'exclude-addresses']);
  });

  it('passes with the pool, the exclusion and the two leases', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });

  it('does not pass with a static address on the PC instead of a lease', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'R1', ['system-view', 'dhcp enable', 'ip pool LAN1', 'gateway-list 198.51.100.1',
      'network 198.51.100.0 mask 255.255.255.0', 'dns-list 8.8.8.8', 'excluded-ip-address 198.51.100.1 198.51.100.10', 'quit', 'return']);
    await typeCommands(built, 'PC1', ['ip 198.51.100.20 255.255.255.0 198.51.100.1']);
    await typeCommands(built, 'PC2', ['dhclient']);
    const failed = failedTasks(evaluateLab(lab, built.devices, built.cables));
    expect(failed).toEqual(['serve-addresses']);
  });

  it('does not pass without the exclusion range (the second task must hold)', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'R1', ['system-view', 'dhcp enable', 'ip pool LAN1', 'gateway-list 198.51.100.1',
      'network 198.51.100.0 mask 255.255.255.0', 'dns-list 8.8.8.8', 'excluded-ip-address 198.51.100.1 198.51.100.5', 'quit', 'return']);
    await typeCommands(built, 'PC1', ['dhclient']);
    await typeCommands(built, 'PC2', ['dhclient']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['exclude-addresses']);
  });
});
