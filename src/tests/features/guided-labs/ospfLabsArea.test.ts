import { describe, expect, it } from 'vitest';
import { evaluateLab } from '../../../features/guided-labs/domain/criteria';
import { buildLab, readLab, solve, typeCommands } from './fixtures';

/** Both Huawei-style OSPF labs must check the area of every advertised network, LANs included. */
const WRONG_LAN: ReadonlyArray<readonly [string, string, string, string]> = [
  ['ospf-single-area', 'R1', 'ospf 1 area 1 network 203.0.113.0 0.0.0.127', 'advertise-networks'],
  ['ospf-single-area', 'R3', 'ospf 1 area 1 network 203.0.113.128 0.0.0.127', 'advertise-networks'],
  ['ospf-two-areas', 'R1', 'ospf 1 area 1 network 192.0.2.0 0.0.0.127', 'backbone'],
  ['ospf-two-areas', 'R3', 'ospf 1 area 0 network 203.0.113.0 0.0.0.127', 'second-area'],
];

describe('OSPF labs: the area of each LAN is checked', () => {
  for (const [id, router, command, taskId] of WRONG_LAN) {
    const lab = readLab(id);

    it(`${id}: passes when solved, not after "${command}" on ${router}`, async () => {
      const built = buildLab(lab);
      await solve(built, id);
      expect(evaluateLab(lab, built.devices, built.cables).pass).toBe(true);

      await typeCommands(built, router, ['system-view', command, 'return']);
      const result = evaluateLab(lab, built.devices, built.cables);
      expect(result.tasks.find((t) => t.taskId === taskId)?.pass).toBe(false);
      expect(result.pass).toBe(false);
    });
  }
});
