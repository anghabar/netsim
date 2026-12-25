import { describe, expect, it } from 'vitest';
import { evaluateLab } from '../../../features/guided-labs/domain/criteria';
import { buildLab, readLab, solve, typeCommands } from './fixtures';

const failedTasks = (result: ReturnType<typeof evaluateLab>): string[] =>
  result.tasks.filter((t) => !t.pass).map((t) => t.taskId);

describe('lab: troubleshooting a VLAN missing on a trunk', () => {
  const lab = readLab('troubleshoot-trunk-missing-vlan');

  it('is unsolved at the start', () => {
    const built = buildLab(lab);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['carry-vlan-10', 'verify']);
  });

  it('passes after the solution', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });

  it('fails when only one end of the trunk carries VLAN 10', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'SW1', ['system-view', 'interface GE0/0/24', 'port trunk allow-pass vlan 10', 'quit', 'return']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['carry-vlan-10', 'verify']);
  });

  it('accepts a different correct answer: allow VLAN 10 and keep VLAN 20', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'SW1', ['system-view', 'interface GE0/0/24', 'port trunk allow-pass vlan 10 20', 'quit', 'return']);
    await typeCommands(built, 'SW2', ['system-view', 'interface GE0/0/24', 'port trunk allow-pass vlan 10 20', 'quit', 'return']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });
});

describe('lab: troubleshooting a wrong gateway on a PC', () => {
  const lab = readLab('troubleshoot-wrong-gateway');

  it('is unsolved at the start', () => {
    const built = buildLab(lab);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['fix-gateway', 'verify']);
  });

  it('passes after the solution', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });

  it('fails when the gateway is still not the router address', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'PC1', ['ip gateway 192.0.2.253']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['fix-gateway', 'verify']);
  });

  it('accepts a different correct answer: set the address again with the right gateway', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'PC1', ['ip set 192.0.2.11 24 192.0.2.1']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });
});

describe('lab: troubleshooting two devices with the same address', () => {
  const lab = readLab('troubleshoot-duplicate-address');

  it('is unsolved at the start', () => {
    const built = buildLab(lab);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['free-address', 'verify']);
  });

  it('passes after the solution', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });

  it('fails when PC2 keeps the same address as PC1', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'PC2', ['ip set 192.0.2.11 24']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['free-address', 'verify']);
  });

  it('accepts a different correct answer: the ip address form', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'PC2', ['ip address 192.0.2.12 24']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });
});
