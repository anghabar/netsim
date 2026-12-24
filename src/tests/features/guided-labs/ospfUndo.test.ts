import { describe, expect, it } from 'vitest';
import { evaluateLab } from '../../../features/guided-labs/domain/criteria';
import { buildLab, readLab, SOLUTIONS, typeCommands, type Built } from './fixtures';

const statements = (built: Built, hostname: string): string[] =>
  (built.devices.find((d) => d.hostname === hostname)?.ospfLsdb ?? [])
    .filter((entry) => entry.type === 'network')
    .map((entry) => `${entry.network} ${entry.wildcard} area ${entry.area}`);

/** Types the solution of a lab, but with extra commands on one router first. */
async function solveWithMistake(built: Built, labId: string, router: string, mistake: string[]): Promise<void> {
  await typeCommands(built, router, mistake);
  for (const [hostname, commands] of SOLUTIONS[labId]) await typeCommands(built, hostname, commands);
}

describe('removing an OSPF network statement (Huawei style)', () => {
  const lab = readLab('ospf-single-area');
  const mistake = ['system-view', 'ospf 1 area 1 network 203.0.113.0 0.0.0.255', 'return'];

  for (const undo of ['undo network 203.0.113.0 0.0.0.255', 'undo ospf 1 area 1 network 203.0.113.0 0.0.0.255']) {
    it(`a wider statement in the wrong area blocks the lab until "${undo}"`, async () => {
      const built = buildLab(lab);
      await solveWithMistake(built, lab.id, 'R1', mistake);
      expect(evaluateLab(lab, built.devices, built.cables).pass).toBe(false);

      const output = await typeCommands(built, 'R1', ['system-view', undo, 'return']);
      expect(output.join('\n')).not.toMatch(/Error/);
      expect(statements(built, 'R1')).not.toContain('203.0.113.0 0.0.0.255 area 1');
      expect(evaluateLab(lab, built.devices, built.cables).pass).toBe(true);
    });
  }

  it('says so when there is no such statement, and keeps the others', async () => {
    const built = buildLab(lab);
    await solveWithMistake(built, lab.id, 'R1', []);
    const before = statements(built, 'R1');
    const output = await typeCommands(built, 'R1', [
      'system-view',
      'undo network 198.51.100.0 0.0.0.3',
      'undo ospf 1 area 1 network 203.0.113.0 0.0.0.127',
    ]);
    expect(output.filter((line) => line.includes('does not exist'))).toHaveLength(2);
    expect(statements(built, 'R1')).toEqual(before);
  });

  it('needs system view and two addresses', async () => {
    const built = buildLab(lab);
    await solveWithMistake(built, lab.id, 'R1', []);
    const before = statements(built, 'R1');
    const output = await typeCommands(built, 'R1', ['undo network 203.0.113.0 0.0.0.127', 'system-view', 'undo network 203.0.113.0']);
    expect(output.filter((line) => line.startsWith('Error'))).toHaveLength(2);
    expect(statements(built, 'R1')).toEqual(before);
  });

  it('typing the same network again with another area replaces the statement', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'R1', ['system-view', 'ospf 1 area 1 network 203.0.113.0 0.0.0.127', 'ospf 1 area 0 network 203.0.113.0 0.0.0.127']);
    expect(statements(built, 'R1')).toEqual(['203.0.113.0 0.0.0.127 area 0']);
  });
});

describe('removing an OSPF network statement (Cisco style)', () => {
  const lab = readLab('cli-ospf-single-area');
  const mistake = ['configure terminal', 'router ospf 1', 'network 192.0.0.0 0.0.255.255 area 1', 'end'];
  const enter = ['configure terminal', 'router ospf 1'];

  it('a wider statement in the wrong area blocks the lab until "no network"', async () => {
    const built = buildLab(lab);
    await solveWithMistake(built, lab.id, 'R1', mistake);
    expect(evaluateLab(lab, built.devices, built.cables).pass).toBe(false);

    const output = await typeCommands(built, 'R1', [...enter, 'no network 192.0.0.0 0.0.255.255 area 1', 'end']);
    expect(output.join('\n')).not.toMatch(/Error/);
    expect(statements(built, 'R1')).not.toContain('192.0.0.0 0.0.255.255 area 1');
    expect(evaluateLab(lab, built.devices, built.cables).pass).toBe(true);
  });

  it('removes only a statement of the named area', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'R1', mistake);
    const output = await typeCommands(built, 'R1', [...enter, 'no network 192.0.0.0 0.0.255.255 area 0']);
    expect(output.join('\n')).toContain('does not exist');
    expect(statements(built, 'R1')).toEqual(['192.0.0.0 0.0.255.255 area 1']);
  });

  it('does not take the Huawei form, and Huawei devices do not take "no network"', async () => {
    const cisco = buildLab(lab);
    await typeCommands(cisco, 'R1', mistake);
    await typeCommands(cisco, 'R1', ['configure terminal', 'undo network 192.0.0.0 0.0.255.255']);
    expect(statements(cisco, 'R1')).toHaveLength(1);

    const huawei = buildLab(readLab('ospf-single-area'));
    await typeCommands(huawei, 'R1', ['system-view', 'ospf 1 area 1 network 203.0.113.0 0.0.0.127', 'no network 203.0.113.0 0.0.0.127 area 1']);
    expect(statements(huawei, 'R1')).toHaveLength(1);
  });
});
