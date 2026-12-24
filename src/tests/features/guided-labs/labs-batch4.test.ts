import { describe, expect, it } from 'vitest';
import { evaluateLab } from '../../../features/guided-labs/domain/criteria';
import { buildLab, readLab, solve, typeCommands } from './fixtures';

const failedTasks = (result: ReturnType<typeof evaluateLab>): string[] =>
  result.tasks.filter((t) => !t.pass).map((t) => t.taskId);

describe('lab: troubleshooting a wrong subnet mask', () => {
  const lab = readLab('troubleshoot-wrong-prefix');

  it('is unsolved at the start', () => {
    const built = buildLab(lab);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['fix-mask', 'verify']);
  });

  it('passes after the solution', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });

  it('fails with a mask that still leaves the gateway outside the network', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'PC1', ['ip set 192.0.2.200 26']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['fix-mask', 'verify']);
  });
});

describe('lab: troubleshooting a port in the wrong VLAN', () => {
  const lab = readLab('troubleshoot-access-port-vlan');

  it('is unsolved at the start', () => {
    const built = buildLab(lab);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['fix-port-vlan', 'verify']);
  });

  it('passes after the solution', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });

  it('fails when the port is moved to a VLAN that does not exist', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'SW1', ['system-view', 'interface GE0/0/2', 'port default vlan 30', 'quit', 'return']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['fix-port-vlan', 'verify']);
  });

  it('accepts a different correct answer: set the link type first, then the VLAN', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'SW1', ['system-view', 'interface GE0/0/2', 'port link-type access', 'port default vlan 10', 'quit', 'return']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });
});

describe('lab: troubleshooting a missing return route', () => {
  const lab = readLab('troubleshoot-missing-return-route');

  it('is unsolved at the start', () => {
    const built = buildLab(lab);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['return-route', 'verify']);
  });

  it('passes after the solution', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });

  it('fails with R2 pointing at its own address as the next hop', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'R2', ['system-view', 'ip route-static 192.0.2.0 24 198.51.100.2', 'return']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['return-route', 'verify']);
  });

  it('accepts a different correct answer: the dotted mask form of the same route', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'R2', ['system-view', 'ip route-static 192.0.2.0 255.255.255.0 198.51.100.1', 'return']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });
});

describe('lab: hosts in the same network and in another network', () => {
  const lab = readLab('same-subnet-hosts');

  it('is unsolved at the start', () => {
    const built = buildLab(lab);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['same-network', 'other-network']);
  });

  it('passes after the solution', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });

  it('fails when PC2 gets an address in another network', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'PC2', ['ip set 198.51.100.12 24']);
    await typeCommands(built, 'PC3', ['ip set 198.51.100.13 24']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['same-network']);
  });

  it('fails when PC3 is put in the same network as PC1', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    await typeCommands(built, 'PC3', ['ip set 192.0.2.13 24']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['other-network']);
  });

  it('fails when PC3 has an address but is not plugged in', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    const pc3 = built.devices.find((d) => d.hostname === 'PC3');
    if (!pc3) throw new Error('no PC3');
    built.cables = built.cables.filter((c) => c.sourceDeviceId !== pc3.id && c.targetDeviceId !== pc3.id);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['other-network']);
  });

  it('fails when PC3 has an address but its port is in the wrong VLAN', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    await typeCommands(built, 'SW1', ['system-view', 'interface GE0/0/3', 'port default vlan 1', 'quit', 'return']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['other-network']);
  });

  it('fails when PC3 has no address even though it is plugged in', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    const pc3 = built.devices.find((d) => d.hostname === 'PC3');
    if (!pc3) throw new Error('no PC3');
    pc3.ports[0].config.ipAddress = undefined;
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['other-network']);
  });
});

describe('lab: switch management address', () => {
  const lab = readLab('switch-management-address');

  it('is unsolved at the start', () => {
    const built = buildLab(lab);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['switch-address', 'reach-switch']);
  });

  it('passes after the solution', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });

  it('fails with an address from another network', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'SW1', ['system-view', 'interface vlanif10', 'ip address 198.51.100.2 24', 'quit', 'return']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['switch-address', 'reach-switch']);
  });

  it('accepts a different correct answer: the dotted mask form of the address', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'SW1', ['system-view', 'interface vlanif10', 'ip address 192.0.2.2 255.255.255.0', 'quit', 'return']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });
});
