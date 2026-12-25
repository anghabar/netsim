import { describe, expect, it } from 'vitest';
import { buildNetworkView } from '../../../features/guided-labs/domain/network';
import { buildLab, readLab, solve, typeCommands } from './fixtures';

const CASES = [
  { id: 'ospf-single-area', show: 'display ip routing-table', line: /^198\.51\.100\.0\/30\s+OSPF\s+10\s+2\s/ },
  { id: 'cli-ospf-single-area', show: 'show ip route', line: /^O 198\.51\.100\.4\/30\s+\[110\/2\] via \S+, \S+/ },
] as const;

describe.each(CASES)('routes learned through OSPF in $id', ({ id, show, line }) => {
  it('are listed by the console and counted the same way', async () => {
    const built = buildLab(readLab(id));
    await solve(built, id);
    const view = buildNetworkView(built.devices, built.cables);
    const router = built.devices.find((d) => d.hostname === 'R1')!;
    const table = view.routingTable(router);
    const learned = table.filter((r) => r.proto === 'OSPF').map((r) => `${r.destination}/${r.mask}`);
    expect(learned.sort()).toEqual([...view.ospfLearned(router)].sort());
    expect(learned).toHaveLength(2);

    const output = await typeCommands(built, 'R1', [show]);
    expect(output.some((l) => line.test(l))).toBe(true);
  });

  it('are absent before OSPF is configured', () => {
    const built = buildLab(readLab(id));
    const router = built.devices.find((d) => d.hostname === 'R1')!;
    expect(buildNetworkView(built.devices, built.cables).routingTable(router).filter((r) => r.proto !== 'Direct')).toEqual([]);
  });
});
