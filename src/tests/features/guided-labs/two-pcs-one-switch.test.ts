import { describe, expect, it } from 'vitest';
import { evaluateLab } from '../../../features/guided-labs/domain/criteria';
import { buildLab, cableTwoPcsOneSwitch, readLab, solve, typeCommands } from './fixtures';
import type { NetworkDevice } from '../../../types/NetworkTypes';

const failedTasks = (result: ReturnType<typeof evaluateLab>): string[] =>
  result.tasks.filter((t) => !t.pass).map((t) => t.taskId);

const cableDirect = (built: ReturnType<typeof buildLab>): void => {
  const pc1 = built.devices.find((device) => device.hostname === 'PC1');
  const pc2 = built.devices.find((device) => device.hostname === 'PC2');
  if (!pc1 || !pc2) throw new Error('missing PC');
  const left = portNamed(pc1, 'eth0');
  const right = portNamed(pc2, 'eth0');
  left.status = 'up';
  left.connectedCableId = 'direct';
  right.status = 'up';
  right.connectedCableId = 'direct';
  built.cables.push({
    id: 'direct',
    type: 'copper',
    sourceDeviceId: pc1.id,
    sourcePortId: left.id,
    targetDeviceId: pc2.id,
    targetPortId: right.id,
  });
};

const portNamed = (device: NetworkDevice, name: string) => {
  const port = device.ports.find((item) => item.name === name);
  if (!port) throw new Error(`missing ${device.hostname} ${name}`);
  return port;
};

describe('lab: two PCs and a switch', () => {
  const lab = readLab('two-pcs-one-switch');

  it('is unsolved on the untouched topology', () => {
    const built = buildLab(lab);
    expect(built.cables).toEqual([]);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([
      'cable-the-pcs',
      'give-addresses',
      'ping-each-other',
      'see-the-mac-table',
    ]);
  });

  it('does not pass after the PCs have addresses but no cables', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(result.pass).toBe(false);
    expect(failedTasks(result)).toEqual([
      'cable-the-pcs',
      'give-addresses',
      'ping-each-other',
      'see-the-mac-table',
    ]);
  });

  it('does not pass after the cables are in place but the PCs have no addresses', () => {
    const built = buildLab(lab);
    cableTwoPcsOneSwitch(built);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(result.pass).toBe(false);
    expect(failedTasks(result)).toEqual(['give-addresses', 'ping-each-other', 'see-the-mac-table']);
  });

  it('does not pass until each PC can ping the other', async () => {
    const built = buildLab(lab);
    cableTwoPcsOneSwitch(built);
    await typeCommands(built, 'PC1', ['ip set 192.0.2.11 24']);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(result.pass).toBe(false);
    expect(failedTasks(result)).toContain('ping-each-other');
    expect(failedTasks(result)).toContain('see-the-mac-table');
  });

  it('passes once the PCs are cabled, addressed, and can reach each other', async () => {
    const built = buildLab(lab);
    cableTwoPcsOneSwitch(built);
    await solve(built, lab.id);
    const ping = await typeCommands(built, 'PC1', ['ping 192.0.2.12']);
    expect(ping.join('\n')).toContain('Reply from 192.0.2.12');
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });

  it('lists both PC MAC addresses on the switch after the cables are in place', async () => {
    const built = buildLab(lab);
    cableTwoPcsOneSwitch(built);
    const pc1 = built.devices.find((device) => device.hostname === 'PC1');
    const pc2 = built.devices.find((device) => device.hostname === 'PC2');
    if (!pc1 || !pc2) throw new Error('missing PC');
    const table = await typeCommands(built, 'SW1', ['display mac-address']);
    const text = table.join('\n');
    expect(text).toContain(pc1.macAddress);
    expect(text).toContain(pc2.macAddress);
    expect(text).toContain('GE0/0/1');
    expect(text).toContain('GE0/0/2');
  });

  it('does not pass when the two PCs are cabled to each other and not to the switch', async () => {
    const built = buildLab(lab);
    cableDirect(built);
    await typeCommands(built, 'PC1', ['ip set 192.0.2.11 24']);
    await typeCommands(built, 'PC2', ['ip set 192.0.2.12 24']);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(result.pass).toBe(false);
    expect(failedTasks(result)).toContain('cable-the-pcs');
  });

  it('fails the ping tasks when one cable is removed after the lab was solved', async () => {
    const built = buildLab(lab);
    cableTwoPcsOneSwitch(built);
    await solve(built, lab.id);
    const pc2 = built.devices.find((device) => device.hostname === 'PC2');
    if (!pc2) throw new Error('no PC2');
    built.cables = built.cables.filter((item) => item.sourceDeviceId !== pc2.id && item.targetDeviceId !== pc2.id);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([
      'cable-the-pcs',
      'ping-each-other',
      'see-the-mac-table',
    ]);
  });
});
