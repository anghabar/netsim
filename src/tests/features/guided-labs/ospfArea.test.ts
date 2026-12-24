import { describe, expect, it } from 'vitest';
import { evaluateLab } from '../../../features/guided-labs/domain/criteria';
import { buildLab, readLab, solve, typeCommands } from './fixtures';

/** The single-area lab must be solved in area 0; a network put in area 1 must not pass. */
describe('ospf-single-area: area check', () => {
  const lab = readLab('ospf-single-area');

  it('passes with every network in area 0 (the solution in fixtures)', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(result.tasks.find((t) => t.taskId === 'advertise-networks')?.pass).toBe(true);
    expect(result.pass).toBe(true);
  });

  it('does not pass when R1 and R2 put their shared link in area 1', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    // R1 and R2 move the 192.0.2.0/30 link into area 1 (the other statements stay in area 0).
    for (const hostname of ['R1', 'R2']) {
      const device = built.devices.find((d) => d.hostname === hostname);
      if (!device) throw new Error(`no ${hostname}`);
      device.ospfLsdb = (device.ospfLsdb ?? []).map((entry) =>
        entry.network === '192.0.2.0' ? { ...entry, area: 1 } : entry,
      );
    }
    const result = evaluateLab(lab, built.devices, built.cables);
    const advertise = result.tasks.find((t) => t.taskId === 'advertise-networks');
    expect(advertise?.pass).toBe(false);
    expect(result.pass).toBe(false);
  });
});
