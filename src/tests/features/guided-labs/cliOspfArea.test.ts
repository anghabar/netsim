import { describe, expect, it } from 'vitest';
import { evaluateLab } from '../../../features/guided-labs/domain/criteria';
import { buildLab, readLab, solve } from './fixtures';

/** The CLI single-area lab must advertise every connected network in area 0, not only the links. */
describe('cli-ospf-single-area: area check', () => {
  const lab = readLab('cli-ospf-single-area');

  /** Moves one network statement of a router to another area, as a typed command would. */
  function moveStatement(built: ReturnType<typeof buildLab>, hostname: string, network: string, area: number): void {
    const device = built.devices.find((d) => d.hostname === hostname);
    if (!device) throw new Error(`no ${hostname}`);
    device.ospfLsdb = (device.ospfLsdb ?? []).map((entry) =>
      entry.network === network ? { ...entry, area } : entry,
    );
  }

  it('passes with every network in area 0 (the solution in fixtures)', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(result.tasks.find((t) => t.taskId === 'advertise-networks')?.pass).toBe(true);
    expect(result.pass).toBe(true);
  });

  it('does not pass when R3 advertises its LAN 203.0.113.0/24 in area 1', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    moveStatement(built, 'R3', '203.0.113.0', 1);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(result.tasks.find((t) => t.taskId === 'advertise-networks')?.pass).toBe(false);
    expect(result.pass).toBe(false);
  });

  it('does not pass when R1 advertises its LAN 192.0.2.0/24 in area 1', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    moveStatement(built, 'R1', '192.0.2.0', 1);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(result.tasks.find((t) => t.taskId === 'advertise-networks')?.pass).toBe(false);
    expect(result.pass).toBe(false);
  });
});
