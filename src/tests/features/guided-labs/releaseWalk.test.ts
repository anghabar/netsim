import { describe, expect, it } from 'vitest';

import { buildNetworkView } from '../../../features/guided-labs/domain/network';
import { buildLab, LAB_FILE_IDS, readLab, readLabText, SOLUTIONS, solve, typeCommands } from './fixtures';

describe('guided lab texts and the console', () => {
  it.each(Object.keys(SOLUTIONS))('%s: the listed solution is accepted line by line', async (id) => {
    await expect(solve(buildLab(readLab(id)), id)).resolves.toBeUndefined();
  });

  it('no text tells the learner to open an interface from the VLAN view', () => {
    // "vlan 10" followed by "interface ..." with no quit or exit in between.
    const fromVlanView = /\bvlan \d+(?:\s*,\s*|\s+and\s+|\s*,?\s*then\s+)(?:int|interface)\b/i;
    const texts = LAB_FILE_IDS.filter((id) => fromVlanView.test(readLabText(id).replace(/(port|interface) [^,."]*vlan \d+/gi, '')));
    expect(texts).toEqual([]);
  });

  it('refuses interface from the VLAN view on a Huawei device, and accepts it after quit', async () => {
    const built = buildLab(readLab('vlans-and-trunks'));
    const refused = await typeCommands(built, 'SW1', ['system-view', 'vlan 10', 'interface GE0/0/1']);
    expect(refused.join('\n')).toMatch(/Error|requires/);
    const accepted = await typeCommands(built, 'SW1', ['quit', 'interface GE0/0/1']);
    expect(accepted.join('\n')).not.toMatch(/Error|requires/);
  });
});

describe('an access group that names a list with no lines yet', () => {
  it('lets traffic through, stays in the running configuration and filters once written', async () => {
    const built = buildLab(readLab('cli-access-list'));
    const solution = SOLUTIONS['cli-access-list'];
    const [hostname, commands] = solution[0];
    const group = commands.find((c) => c.startsWith('ip access-group'));
    const lines = commands.filter((c) => c.startsWith('access-list'));
    expect(group).toBeDefined();
    expect(lines.length).toBeGreaterThan(0);

    await typeCommands(built, hostname, commands.filter((c) => !c.startsWith('access-list')));
    const router = () => built.devices.find((d) => d.hostname === hostname)!;
    expect(router().aclRules?.filter((rule) => rule.interfaceId)).toHaveLength(1);
    const running = await typeCommands(built, hostname, ['enable', 'show running-config']);
    expect(running.join('\n')).toContain(group);
    expect(running.join('\n')).not.toMatch(/^access-list/m);

    const lab = readLab('cli-access-list');
    const view = () => buildNetworkView(built.devices, built.cables);
    const blocked = lab.tasks.flatMap((task) => task.criteria).flatMap((c) =>
      (c.type === 'ip-reachable' || c.type === 'service-reachable') && c.expected === false ? [c] : [],
    );
    expect(blocked.length).toBeGreaterThan(0);
    const reaches = (c: (typeof blocked)[number]) =>
      view().ipReachable(
        built.devices.find((d) => d.hostname === c.from)!,
        c.address,
        c.type === 'service-reachable' ? { protocol: c.protocol, port: c.port } : undefined,
      );
    expect(blocked.map(reaches)).toEqual(blocked.map(() => true));

    await typeCommands(built, hostname, ['configure terminal', ...lines, 'end']);
    expect(blocked.map(reaches)).toEqual(blocked.map(() => false));
  });
});
