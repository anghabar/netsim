import { describe, expect, it } from 'vitest';
import { evaluateLab } from '../../../features/guided-labs/domain/criteria';
import { buildLab, readLab, SOLUTIONS, typeCommands } from './fixtures';

describe('backup static route lab', () => {
  it('refuses a backup route that would be preferred to the main one', async () => {
    const lab = readLab('backup-static-route');
    const built = buildLab(lab);
    for (const [device, commands] of SOLUTIONS['backup-static-route']) {
      await typeCommands(built, device, commands.map((line) => (device === 'R1' ? line.replace('preference 120', 'preference 50') : line)));
    }
    const verdict = evaluateLab(lab, built.devices, built.cables);
    expect(verdict.tasks.filter((task) => !task.pass).map((task) => task.taskId)).toEqual(['backup-route-r1']);
  });
});
