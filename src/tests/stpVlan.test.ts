import { describe, expect, it } from 'vitest';
import { parseGuidedLab } from '../features/guided-labs/domain/guards';
import type { GuidedLab } from '../features/guided-labs/domain/types';
import { buildLab, typeCommands, type Built } from './features/guided-labs/fixtures';

/** Two switches of 28 ports joined by two cables, one of them on port 10. */
async function pair(): Promise<Built> {
  const setup: GuidedLab['setup'] = {
    devices: [
      { name: 'SW1', model: 'Huawei-S5700-28TP' },
      { name: 'SW2', model: 'Huawei-S5700-28TP' },
    ],
    links: [
      { from: 'SW1:GE0/0/2', to: 'SW2:GE0/0/2' },
      { from: 'SW1:GE0/0/10', to: 'SW2:GE0/0/10' },
    ],
    ports: [],
  };
  const parsed = parseGuidedLab({
    formatVersion: 1,
    id: 'stp-vlan',
    title: 'Spanning tree of one VLAN',
    level: 'beginner',
    minutes: 10,
    summary: 'Two switches and two cables.',
    objectives: ['Read the port roles'],
    setup,
    tasks: [
      {
        id: 'stp-on',
        title: 'Turn spanning tree on',
        description: 'Enable spanning tree on the first switch.',
        hints: ['Use system view.'],
        criteria: [{ type: 'stp-enabled', device: 'SW1', label: 'Spanning tree is on' }],
      },
    ],
  });
  if (!parsed.ok) throw new Error(`lab invalid at ${parsed.error.path}`);
  const built = buildLab(parsed.value);
  for (const host of ['SW1', 'SW2']) await typeCommands(built, host, ['system-view', 'stp enable', 'return']);
  await typeCommands(built, 'SW1', ['system-view', 'stp root primary', 'return']);
  return built;
}

const rows = (lines: string[]): string[] => lines.filter((line) => line.startsWith('GigabitEthernet'));
const names = (lines: string[]): string[] => rows(lines).map((line) => line.split(' ')[0]);

describe('display stp with ten ports or more', () => {
  it('keeps the role, state and flags of every port under their headings', async () => {
    const lines = await typeCommands(await pair(), 'SW2', ['display stp']);
    const header = lines.find((line) => line.startsWith('Port'));
    if (!header) throw new Error('missing header');
    expect(rows(lines)).toHaveLength(28);
    for (const line of rows(lines)) {
      expect(line.slice(header.indexOf('Role'))).toMatch(/^(DESI|ROOT|ALTE|BACK|-) /);
      expect(line.slice(header.indexOf('State'))).toMatch(/^(FORWARDING|DISCARDING|down|-) /);
      expect(line.slice(header.indexOf('Flags'))).toMatch(/^Normal /);
      expect(line.slice(header.indexOf('Counters'))).toBe('None');
    }
  });
});

describe('display stp vlan', () => {
  it('lists the ports that carry the VLAN, with the roles of the one spanning tree', async () => {
    const built = await pair();
    await typeCommands(built, 'SW2', [
      'system-view', 'vlan 20', 'quit',
      'interface GE0/0/10', 'port link-type access', 'port default vlan 20', 'return',
    ]);
    const twenty = await typeCommands(built, 'SW2', ['display stp vlan 20']);
    expect(names(twenty)).toEqual(['GigabitEthernet0/0/10']);
    expect(rows(twenty)[0]).toMatch(/ALTE\s+DISCARDING/);

    const one = await typeCommands(built, 'SW2', ['dis stp vlan 1']);
    expect(names(one)).toEqual(['GigabitEthernet0/0/2']);
    expect(rows(one)[0]).toMatch(/ROOT\s+FORWARDING/);
  });

  it('says when the switch has no such VLAN', async () => {
    const built = await pair();
    expect((await typeCommands(built, 'SW2', ['display stp vlan 99'])).join('\n')).toContain('Error: VLAN 99 does not exist.');
    expect((await typeCommands(built, 'SW2', ['display stp vlan 5000'])).join('\n')).toContain('Error: VLAN must be 1 to 4094.');
  });
});
