import { describe, expect, it } from 'vitest';
import { evaluateLab } from '../../../features/guided-labs/domain/criteria';
import { buildLab, readLab, solve, typeCommands } from './fixtures';

const LAB = 'backup-static-route';

const failedTasks = (result: ReturnType<typeof evaluateLab>): string[] =>
  result.tasks.filter((t) => !t.pass).map((t) => t.taskId);

const MAIN_ONLY: Array<[string, string[]]> = [
  ['R1', ['system-view', 'ip route-static 203.0.113.0 24 192.0.2.2', 'return']],
  ['R2', ['system-view', 'ip route-static 198.51.100.0 24 192.0.2.1', 'return']],
];

describe(`lab: ${LAB}`, () => {
  const lab = readLab(LAB);

  it('is unsolved before any route is written', () => {
    const built = buildLab(lab);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([
      'main-route-r1',
      'main-route-r2',
      'backup-route-r1',
      'backup-route-r2',
      'verify-reachability',
    ]);
  });

  it('passes with the main link up', async () => {
    const built = buildLab(lab);
    await solve(built, LAB);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });

  it.each([
    ['R1', 'GE0/0/0'],
    ['R2', 'GE0/0/0'],
  ])('keeps working when the main link is shut at %s %s', async (device, port) => {
    const built = buildLab(lab);
    await solve(built, LAB);
    await typeCommands(built, device, ['system-view', `interface ${port}`, 'shutdown', 'return']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });

  it('uses the main route while the main link is up and shows only that route', async () => {
    const built = buildLab(lab);
    await solve(built, LAB);
    const lines = await typeCommands(built, 'R1', ['display ip routing-table']);
    const rows = lines.filter((line) => line.startsWith('203.0.113.0/24'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('192.0.2.2');
    expect(rows[0]).toMatch(/Static\s+60\b/);
  });

  it('shows the backup route once the main link is shut', async () => {
    const built = buildLab(lab);
    await solve(built, LAB);
    await typeCommands(built, 'R1', ['system-view', 'interface GE0/0/0', 'shutdown', 'return']);
    const lines = await typeCommands(built, 'R1', ['display ip routing-table']);
    const rows = lines.filter((line) => line.startsWith('203.0.113.0/24'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('192.0.2.6');
    expect(rows[0]).toMatch(/Static\s+120\b/);
  });

  it('breaks when the main link is shut and there is no backup route', async () => {
    const built = buildLab(lab);
    for (const [hostname, commands] of MAIN_ONLY) await typeCommands(built, hostname, commands);
    await typeCommands(built, 'R1', ['system-view', 'interface GE0/0/0', 'shutdown', 'return']);
    const failed = failedTasks(evaluateLab(lab, built.devices, built.cables));
    expect(failed).toContain('verify-reachability');
  });
});
