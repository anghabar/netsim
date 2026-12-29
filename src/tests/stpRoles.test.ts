import { describe, expect, it } from 'vitest';
import { parseGuidedLab } from '../features/guided-labs/domain/guards';
import { buildNetworkView } from '../features/guided-labs/domain/network';
import type { GuidedLab } from '../features/guided-labs/domain/types';
import { buildLab, cablePorts, readLab, typeCommands, type Built } from './features/guided-labs/fixtures';

const device = (built: Built, hostname: string) => {
  const found = built.devices.find((d) => d.hostname === hostname);
  if (!found) throw new Error(`missing ${hostname}`);
  return found;
};

const lineOf = (lines: string[], port: string): string => {
  const names = [port, port.replace(/^GE/, 'GigabitEthernet'), port.replace(/^GE0\/0\//, 'Gi0/')];
  const found = lines.find((line) => names.some((name) => line.includes(name)));
  if (!found) throw new Error(`no line for ${port} in:\n${lines.join('\n')}`);
  return found;
};

const blockingPorts = async (built: Built, hosts: readonly string[], command: string): Promise<string[]> => {
  const blocked: string[] = [];
  for (const host of hosts) {
    const lines = await typeCommands(built, host, [command]);
    for (const port of device(built, host).ports) {
      const names = [port.name, port.name.replace(/^GE/, 'GigabitEthernet'), port.name.replace(/^GE0\/0\//, 'Gi0/')];
      const line = lines.find((row) => names.some((name) => row.includes(name)));
      if (line && (/\bDISCARDING\b/.test(line) || /\bBLK\b/.test(line) || /\bALTE\b/.test(line) || /\bAltn\b/.test(line))) {
        blocked.push(`${host}:${port.name}`);
      }
    }
  }
  return blocked.sort();
};

async function enableTriangle(root: 'SW2' | null = 'SW2'): Promise<Built> {
  const built = buildLab(readLab('spanning-tree-root'));
  for (const host of ['SW1', 'SW2', 'SW3']) {
    await typeCommands(built, host, ['system-view', 'stp enable', 'return']);
  }
  if (root) await typeCommands(built, root, ['system-view', 'stp root primary', 'return']);
  return built;
}

function customLab(devices: GuidedLab['setup']['devices'], links: GuidedLab['setup']['links']): Built {
  const parsed = parseGuidedLab({
    formatVersion: 1,
    id: 'stp-roles',
    title: 'Spanning tree roles',
    level: 'beginner',
    minutes: 10,
    summary: 'Switches in a loop.',
    objectives: ['See the port spanning tree blocks'],
    setup: { devices, links, ports: [] },
    tasks: [
      {
        id: 'stp-on',
        title: 'Turn spanning tree on',
        description: 'Enable spanning tree on the first switch.',
        hints: ['Use system view.'],
        criteria: [{ type: 'stp-enabled', device: devices[0].name, label: 'Spanning tree is on' }],
      },
    ],
  });
  if (!parsed.ok) throw new Error(`lab invalid at ${parsed.error.path}`);
  return buildLab(parsed.value);
}

describe('spanning tree roles on the console', () => {
  it('shows the root, designated and blocked ports of three switches in a loop', async () => {
    const built = await enableTriangle();
    const view = buildNetworkView(built.devices, built.cables);
    expect(view.stpRoots).toEqual(['SW2']);
    expect(view.blockedPorts).toEqual(['SW3:GE0/0/2']);

    const sw2 = await typeCommands(built, 'SW2', ['display stp']);
    expect(lineOf(sw2, 'GE0/0/1')).toMatch(/DESI\s+FORWARDING/);
    expect(lineOf(sw2, 'GE0/0/2')).toMatch(/DESI\s+FORWARDING/);

    const sw3 = await typeCommands(built, 'SW3', ['display stp']);
    expect(lineOf(sw3, 'GE0/0/1')).toMatch(/ROOT\s+FORWARDING/);
    expect(lineOf(sw3, 'GE0/0/2')).toMatch(/ALTE\s+DISCARDING/);
    // One row of the console at 1440 px holds 55 characters.
    const rows = sw3.filter((line) => line.startsWith('Port') || line.startsWith('GigabitEthernet'));
    expect(rows.length).toBeGreaterThan(2);
    expect(Math.max(...rows.map((row) => row.length))).toBeLessThanOrEqual(55);

    const brief = await typeCommands(built, 'SW3', ['display stp brief']);
    expect(brief.join('\n')).toContain('MSTID');
    expect(brief.join('\n')).toContain('STP State');
    expect(brief.join('\n')).toContain('Protection');
    expect(lineOf(brief, 'GE0/0/2')).toMatch(/ALTE\s+DISCARDING/);
    expect(brief.join('\n')).not.toContain('Counters');
    expect(brief.some((line) => line.includes('GE0/0/') && !line.includes('GigabitEthernet'))).toBe(false);

    expect(await blockingPorts(built, ['SW1', 'SW2', 'SW3'], 'display stp')).toEqual(['SW3:GE0/0/2']);
  });

  it('keeps the columns in place with long port names and with PortFast', async () => {
    const built = await enableTriangle();
    const sw3 = device(built, 'SW3');
    sw3.ports.forEach((port, index) => {
      port.name = `XGE0/0/${index + 1}`;
    });
    sw3.ports[1].config.portFast = true;
    const shown = await typeCommands(built, 'SW3', ['display stp']);
    const head = shown.find((line) => line.startsWith('Port'));
    const rows = shown.filter((line) => line.startsWith('XGigabitEthernet'));
    if (!head) throw new Error('missing header');
    expect(rows.some((row) => row.startsWith('XGigabitEthernet0/0/10 '))).toBe(true);
    expect(rows.some((row) => row.includes('PortFast'))).toBe(true);
    for (const title of ['Role', 'State', 'Flags', 'Counters']) {
      const at = head.indexOf(title);
      rows.forEach((row) => expect(row.slice(at - 1, at + 1), `${title}: ${row}`).toMatch(/^ \S$/));
    }
  });

  it('moves the blocked port when another switch becomes the root', async () => {
    const built = await enableTriangle();
    await typeCommands(built, 'SW1', ['system-view', 'stp root primary', 'return']);

    const view = buildNetworkView(built.devices, built.cables);
    expect(view.stpRoots).toEqual(['SW1']);
    expect(view.blockedPorts).toHaveLength(1);
    expect(view.blockedPorts[0]).not.toBe('SW3:GE0/0/2');

    const shown = await blockingPorts(built, ['SW1', 'SW2', 'SW3'], 'display stp');
    expect(shown).toEqual(view.blockedPorts);
    const sw3 = await typeCommands(built, 'SW3', ['display stp']);
    expect(lineOf(sw3, 'GE0/0/2')).toMatch(/FORWARDING/);
  });

  it('clears the blocked port when the loop cable is removed, and blocks again when it returns', async () => {
    const built = await enableTriangle();
    const sw1 = device(built, 'SW1');
    const sw3 = device(built, 'SW3');
    const left = sw1.ports.find((p) => p.name === 'GE0/0/2');
    const right = sw3.ports.find((p) => p.name === 'GE0/0/2');
    if (!left || !right) throw new Error('missing loop ports');

    built.cables = built.cables.filter((cable) => cable.sourcePortId !== left.id && cable.targetPortId !== left.id);
    left.status = 'down';
    left.connectedCableId = null;
    right.status = 'down';
    right.connectedCableId = null;

    expect(buildNetworkView(built.devices, built.cables).blockedPorts).toEqual([]);
    expect(await blockingPorts(built, ['SW1', 'SW2', 'SW3'], 'display stp')).toEqual([]);
    const open = await typeCommands(built, 'SW3', ['display stp brief']);
    expect(open.join('\n')).not.toContain('GigabitEthernet0/0/2');

    cablePorts(built, 'SW1', 'GE0/0/2', 'SW3', 'GE0/0/2');
    expect(buildNetworkView(built.devices, built.cables).blockedPorts).toEqual(['SW3:GE0/0/2']);
    const again = await typeCommands(built, 'SW3', ['display stp brief']);
    expect(lineOf(again, 'GE0/0/2')).toMatch(/ALTE\s+DISCARDING/);
  });

  it('blocks one port in each of two loops', async () => {
    const built = customLab(
      [
        { name: 'SW1', model: 'Huawei-S5700-28TP' },
        { name: 'SW2', model: 'Huawei-S5700-28TP' },
        { name: 'SW3', model: 'Huawei-S5700-28TP' },
        { name: 'SW4', model: 'Huawei-S5700-28TP' },
      ],
      [
        { from: 'SW1:GE0/0/1', to: 'SW2:GE0/0/1' },
        { from: 'SW2:GE0/0/2', to: 'SW3:GE0/0/1' },
        { from: 'SW3:GE0/0/2', to: 'SW1:GE0/0/2' },
        { from: 'SW2:GE0/0/3', to: 'SW4:GE0/0/1' },
        { from: 'SW4:GE0/0/2', to: 'SW3:GE0/0/3' },
      ],
    );
    for (const host of ['SW1', 'SW2', 'SW3', 'SW4']) {
      await typeCommands(built, host, ['system-view', 'stp enable', 'return']);
    }
    await typeCommands(built, 'SW2', ['system-view', 'stp root primary', 'return']);

    const view = buildNetworkView(built.devices, built.cables);
    expect(view.stpRoots).toEqual(['SW2']);
    expect(view.blockedPorts).toHaveLength(2);
    expect(await blockingPorts(built, ['SW1', 'SW2', 'SW3', 'SW4'], 'display stp')).toEqual([...view.blockedPorts].sort());
  });

  it('leaves the loop uncut when one switch has spanning tree off', async () => {
    const built = buildLab(readLab('spanning-tree-root'));
    await typeCommands(built, 'SW1', ['system-view', 'stp enable', 'return']);
    await typeCommands(built, 'SW2', ['system-view', 'stp enable', 'stp root primary', 'return']);

    const view = buildNetworkView(built.devices, built.cables);
    expect(view.blockedPorts).toEqual([]);
    expect(await blockingPorts(built, ['SW1', 'SW2'], 'display stp')).toEqual([]);
    const sw3 = await typeCommands(built, 'SW3', ['display stp']);
    expect(sw3.join('\n')).toContain('Spanning tree is disabled.');
    expect(lineOf(sw3, 'GE0/0/2')).toMatch(/-\s+-/);
  });

  it('lets ping cross the loop while the blocked port does not carry the frame', async () => {
    const built = customLab(
      [
        { name: 'SW1', model: 'Huawei-S5700-28TP' },
        { name: 'SW2', model: 'Huawei-S5700-28TP' },
        { name: 'SW3', model: 'Huawei-S5700-28TP' },
        { name: 'PC1', model: 'PC' },
        { name: 'PC2', model: 'PC' },
      ],
      [
        { from: 'SW1:GE0/0/1', to: 'SW2:GE0/0/1' },
        { from: 'SW2:GE0/0/2', to: 'SW3:GE0/0/1' },
        { from: 'SW3:GE0/0/2', to: 'SW1:GE0/0/2' },
        { from: 'PC1:eth0', to: 'SW1:GE0/0/3' },
        { from: 'PC2:eth0', to: 'SW3:GE0/0/3' },
      ],
    );
    for (const host of ['SW1', 'SW2', 'SW3']) {
      await typeCommands(built, host, ['system-view', 'stp enable', 'return']);
    }
    await typeCommands(built, 'SW2', ['system-view', 'stp root primary', 'return']);
    await typeCommands(built, 'PC1', ['ip set 192.0.2.11 24']);
    await typeCommands(built, 'PC2', ['ip set 192.0.2.12 24']);

    const view = buildNetworkView(built.devices, built.cables);
    expect(view.blockedPorts).toEqual(['SW3:GE0/0/2']);
    expect(view.l2Reachable(device(built, 'PC1'), device(built, 'PC2'))).toBe(true);
    const ping = await typeCommands(built, 'PC1', ['ping 192.0.2.12']);
    expect(ping.join('\n')).toContain('Reply from 192.0.2.12');

    const sw3 = device(built, 'SW3');
    const blocked = sw3.ports.find((p) => p.name === 'GE0/0/2');
    if (!blocked) throw new Error('missing blocked port');
    expect(view.stpPort(sw3, blocked)?.blocked).toBe(true);
  });

  it('shows the elected role even when an old save still stores another role on the port', async () => {
    const built = await enableTriangle();
    const sw3 = device(built, 'SW3');
    for (const port of sw3.ports) {
      port.stpRole = 'DESI';
      port.stpStatus = 'forwarding';
    }
    const saved = JSON.parse(JSON.stringify(built)) as Built;
    const lines = await typeCommands(saved, 'SW3', ['display stp']);
    expect(lineOf(lines, 'GE0/0/2')).toMatch(/ALTE\s+DISCARDING/);
    expect(lineOf(lines, 'GE0/0/2')).not.toMatch(/DESI/);
  });

  it('opens a topology whose ports have no spanning tree role stored', async () => {
    const built = await enableTriangle();
    for (const sw of built.devices) {
      for (const port of sw.ports) {
        delete port.stpRole;
        delete port.stpStatus;
      }
    }
    const lines = await typeCommands(built, 'SW3', ['display stp']);
    expect(lineOf(lines, 'GE0/0/2')).toMatch(/ALTE\s+DISCARDING/);
  });

  it('shows the same blocked port on a Cisco switch with show spanning-tree', async () => {
    const built = customLab(
      [
        { name: 'SW1', model: 'Cisco-Catalyst-2960L' },
        { name: 'SW2', model: 'Cisco-Catalyst-2960L' },
        { name: 'SW3', model: 'Cisco-Catalyst-2960L' },
      ],
      [
        { from: 'SW1:GE0/0/1', to: 'SW2:GE0/0/1' },
        { from: 'SW2:GE0/0/2', to: 'SW3:GE0/0/1' },
        { from: 'SW3:GE0/0/2', to: 'SW1:GE0/0/2' },
      ],
    );
    for (const host of ['SW1', 'SW2', 'SW3']) {
      await typeCommands(built, host, ['configure terminal', 'stp enable', 'end']);
    }
    await typeCommands(built, 'SW2', ['configure terminal', 'stp root primary', 'end']);

    const view = buildNetworkView(built.devices, built.cables);
    expect(view.blockedPorts).toHaveLength(1);
    const [host, port] = view.blockedPorts[0].split(':');
    const lines = await typeCommands(built, host, ['show spanning-tree']);
    expect(lines.join('\n')).toContain('VLAN0001');
    expect(lines.join('\n')).toContain('Interface');
    expect(lines.join('\n')).toContain('Prio.Nbr');
    expect(lineOf(lines, port)).toMatch(/Altn\s+BLK/);
    const vlan = await typeCommands(built, host, ['show spanning-tree vlan 1']);
    expect(lineOf(vlan, port)).toMatch(/Altn\s+BLK/);
  });

  it('updates the displayed state when a port of the loop is shut', async () => {
    const built = await enableTriangle();
    await typeCommands(built, 'SW1', ['system-view', 'interface GE0/0/2', 'shutdown', 'return']);
    expect(buildNetworkView(built.devices, built.cables).blockedPorts).toEqual([]);
    const sw3 = await typeCommands(built, 'SW3', ['display stp']);
    expect(lineOf(sw3, 'GE0/0/2')).toMatch(/down/);
    expect(lineOf(sw3, 'GE0/0/2')).not.toMatch(/DISCARDING/);
  });

  it('picks the root port by the neighbour port number when two cables are crossed', async () => {
    const built = customLab(
      [
        { name: 'SW1', model: 'Huawei-S5700-28TP' },
        { name: 'SW2', model: 'Huawei-S5700-28TP' },
      ],
      [
        { from: 'SW1:GE0/0/1', to: 'SW2:GE0/0/2' },
        { from: 'SW1:GE0/0/2', to: 'SW2:GE0/0/1' },
      ],
    );
    for (const host of ['SW1', 'SW2']) {
      await typeCommands(built, host, ['system-view', 'stp enable', 'return']);
    }
    await typeCommands(built, 'SW1', ['system-view', 'stp root primary', 'return']);
    expect(buildNetworkView(built.devices, built.cables).blockedPorts).toEqual(['SW2:GE0/0/1']);
  });

  it('picks the root port by number when the ports are 2 and 10', async () => {
    const built = customLab(
      [
        { name: 'SW1', model: 'Huawei-S5700-28TP' },
        { name: 'SW2', model: 'Huawei-S5700-28TP' },
      ],
      [
        { from: 'SW1:GE0/0/2', to: 'SW2:GE0/0/2' },
        { from: 'SW1:GE0/0/10', to: 'SW2:GE0/0/10' },
      ],
    );
    for (const host of ['SW1', 'SW2']) {
      await typeCommands(built, host, ['system-view', 'stp enable', 'return']);
    }
    await typeCommands(built, 'SW1', ['system-view', 'stp root primary', 'return']);
    expect(buildNetworkView(built.devices, built.cables).blockedPorts).toEqual(['SW2:GE0/0/10']);
  });

  it('treats a bundled Eth-Trunk as one spanning tree link', async () => {
    const built = buildLab(readLab('link-aggregation'));
    for (const host of ['SW1', 'SW2']) {
      await typeCommands(built, host, [
        'system-view',
        'stp enable',
        'interface eth-trunk 1',
        'lacp mode active',
        'quit',
        'interface GE0/0/1',
        'eth-trunk 1',
        'quit',
        'interface GE0/0/2',
        'eth-trunk 1',
        'return',
      ]);
    }
    await typeCommands(built, 'SW1', ['system-view', 'stp root primary', 'return']);
    const view = buildNetworkView(built.devices, built.cables);
    expect(view.blockedPorts).toEqual([]);
    const sw2 = device(built, 'SW2');
    for (const name of ['GE0/0/1', 'GE0/0/2']) {
      const port = sw2.ports.find((item) => item.name === name);
      if (!port) throw new Error(`missing ${name}`);
      expect(view.stpPort(sw2, port)?.blocked).not.toBe(true);
    }
    const brief = await typeCommands(built, 'SW2', ['display stp brief']);
    expect(lineOf(brief, 'GE0/0/1')).toMatch(/ROOT\s+FORWARDING/);
    expect(lineOf(brief, 'GE0/0/2')).toMatch(/ROOT\s+FORWARDING/);
  });

  it('lets a Cisco switch set the root and the priority with spanning-tree vlan', async () => {
    const built = customLab(
      [
        { name: 'SW1', model: 'Cisco-Catalyst-2960L' },
        { name: 'SW2', model: 'Cisco-Catalyst-2960L' },
        { name: 'SW3', model: 'Cisco-Catalyst-2960L' },
      ],
      [
        { from: 'SW1:GE0/0/1', to: 'SW2:GE0/0/1' },
        { from: 'SW2:GE0/0/2', to: 'SW3:GE0/0/1' },
        { from: 'SW3:GE0/0/2', to: 'SW1:GE0/0/2' },
      ],
    );
    for (const host of ['SW1', 'SW2', 'SW3']) {
      await typeCommands(built, host, ['configure terminal', 'stp enable', 'end']);
    }
    await typeCommands(built, 'SW2', ['configure terminal', 'spanning-tree vlan 1 root primary', 'end']);
    expect(device(built, 'SW2').stpPriority).toBe(24576);
    expect(buildNetworkView(built.devices, built.cables).stpRoots).toEqual(['SW2']);

    await typeCommands(built, 'SW1', ['configure terminal', 'spanning-tree vlan 1 priority 4096', 'end']);
    expect(device(built, 'SW1').stpPriority).toBe(4096);
    expect(buildNetworkView(built.devices, built.cables).stpRoots).toEqual(['SW1']);

    await typeCommands(built, 'SW3', ['configure terminal', 'spanning-tree vlan 1 root secondary', 'end']);
    expect(device(built, 'SW3').stpPriority).toBe(28672);
  });


  it('does not treat an Eth-Trunk that failed to form as one link', async () => {
    const triangle = await enableTriangle(null);
    await typeCommands(triangle, 'SW1', ['system-view', 'stp root primary', 'return']);
    const beforeTrunk = buildNetworkView(triangle.devices, triangle.cables).blockedPorts;
    expect(beforeTrunk).toHaveLength(1);
    await typeCommands(triangle, 'SW3', [
      'system-view',
      'interface eth-trunk 1',
      'quit',
      'interface GE0/0/1',
      'eth-trunk 1',
      'quit',
      'interface GE0/0/2',
      'eth-trunk 1',
      'return',
    ]);
    expect(buildNetworkView(triangle.devices, triangle.cables).blockedPorts).toEqual(beforeTrunk);
    const mixed = await typeCommands(triangle, 'SW3', ['display stp brief']);
    const blockedName = beforeTrunk[0].split(':')[1];
    expect(lineOf(mixed, blockedName)).toMatch(/ALTE\s+DISCARDING/);
    const roles = [lineOf(mixed, 'GE0/0/1'), lineOf(mixed, 'GE0/0/2')];
    expect(roles.filter((line) => /\bROOT\b/.test(line))).toHaveLength(1);

    const passive = buildLab(readLab('link-aggregation'));
    for (const host of ['SW1', 'SW2']) {
      await typeCommands(passive, host, [
        'system-view',
        'stp enable',
        'interface eth-trunk 1',
        'lacp mode passive',
        'quit',
        'interface GE0/0/1',
        'eth-trunk 1',
        'quit',
        'interface GE0/0/2',
        'eth-trunk 1',
        'return',
      ]);
    }
    await typeCommands(passive, 'SW1', ['system-view', 'stp root primary', 'return']);
    expect(buildNetworkView(passive.devices, passive.cables).blockedPorts).toEqual(['SW2:GE0/0/2']);

    const oneSide = buildLab(readLab('link-aggregation'));
    await typeCommands(oneSide, 'SW1', ['system-view', 'stp enable', 'stp root primary', 'return']);
    await typeCommands(oneSide, 'SW2', [
      'system-view',
      'stp enable',
      'interface eth-trunk 1',
      'lacp mode active',
      'quit',
      'interface GE0/0/1',
      'eth-trunk 1',
      'quit',
      'interface GE0/0/2',
      'eth-trunk 1',
      'return',
    ]);
    expect(buildNetworkView(oneSide.devices, oneSide.cables).blockedPorts).toEqual(['SW2:GE0/0/2']);
  });

  it('blocks the same port when a bundle sits beside a single link, in any cable order', async () => {
    const setup = async (): Promise<Built> => {
      const built = customLab(
        [
          { name: 'SW1', model: 'Huawei-S5700-28TP' },
          { name: 'SW2', model: 'Huawei-S5700-28TP' },
        ],
        [
          { from: 'SW1:GE0/0/1', to: 'SW2:GE0/0/1' },
          { from: 'SW1:GE0/0/2', to: 'SW2:GE0/0/2' },
          { from: 'SW1:GE0/0/3', to: 'SW2:GE0/0/3' },
        ],
      );
      for (const host of ['SW1', 'SW2']) {
        await typeCommands(built, host, [
          'system-view',
          'stp enable',
          'interface eth-trunk 1',
          'lacp mode active',
          'quit',
          'interface GE0/0/1',
          'eth-trunk 1',
          'quit',
          'interface GE0/0/3',
          'eth-trunk 1',
          'return',
        ]);
      }
      await typeCommands(built, 'SW1', ['system-view', 'stp root primary', 'return']);
      return built;
    };

    const drawn = await setup();
    expect(buildNetworkView(drawn.devices, drawn.cables).blockedPorts).toEqual(['SW2:GE0/0/2']);
    drawn.cables = [...drawn.cables].reverse();
    expect(buildNetworkView(drawn.devices, drawn.cables).blockedPorts).toEqual(['SW2:GE0/0/2']);
  });

  it('shows each switch the root of its own spanning tree', async () => {
    const built = customLab(
      [
        { name: 'SW1', model: 'Cisco-Catalyst-2960L' },
        { name: 'SW2', model: 'Cisco-Catalyst-2960L' },
        { name: 'SW3', model: 'Cisco-Catalyst-2960L' },
        { name: 'SW4', model: 'Cisco-Catalyst-2960L' },
      ],
      [
        { from: 'SW1:GE0/0/1', to: 'SW2:GE0/0/1' },
        { from: 'SW3:GE0/0/1', to: 'SW4:GE0/0/1' },
      ],
    );
    for (const host of ['SW1', 'SW2', 'SW3', 'SW4']) {
      await typeCommands(built, host, ['configure terminal', 'stp enable', 'end']);
    }
    await typeCommands(built, 'SW1', ['configure terminal', 'spanning-tree vlan 1 root primary', 'end']);
    await typeCommands(built, 'SW3', ['configure terminal', 'spanning-tree vlan 1 root primary', 'end']);

    const ciscoMac = (mac: string | undefined): string => {
      const hex = (mac ?? '').replace(/[^0-9a-fA-F]/g, '').toLowerCase();
      return `${hex.slice(0, 4)}.${hex.slice(4, 8)}.${hex.slice(8, 12)}`;
    };
    const sw3 = (await typeCommands(built, 'SW3', ['show spanning-tree'])).join('\n');
    expect(sw3).toContain('This bridge is the root');
    expect(sw3).toContain(ciscoMac(device(built, 'SW3').macAddress));
    expect(sw3).not.toContain(ciscoMac(device(built, 'SW1').macAddress));
    expect(sw3).not.toMatch(/Cost\s+0/);

    const sw4 = (await typeCommands(built, 'SW4', ['show spanning-tree'])).join('\n');
    expect(sw4).not.toContain('This bridge is the root');
    expect(sw4).toContain('Cost');
  });

  it('prints the path cost to the root, not only the root port cost', async () => {
    const built = customLab(
      [
        { name: 'SW1', model: 'Cisco-Catalyst-2960L' },
        { name: 'SW2', model: 'Cisco-Catalyst-2960L' },
        { name: 'SW3', model: 'Cisco-Catalyst-2960L' },
      ],
      [
        { from: 'SW1:GE0/0/1', to: 'SW2:GE0/0/1' },
        { from: 'SW2:GE0/0/2', to: 'SW3:GE0/0/1' },
      ],
    );
    for (const host of ['SW1', 'SW2', 'SW3']) {
      await typeCommands(built, host, ['configure terminal', 'stp enable', 'end']);
    }
    await typeCommands(built, 'SW1', ['configure terminal', 'spanning-tree vlan 1 root primary', 'end']);
    const sw2 = (await typeCommands(built, 'SW2', ['show spanning-tree'])).join('\n');
    const sw3 = (await typeCommands(built, 'SW3', ['show spanning-tree'])).join('\n');
    expect(sw2).toMatch(/Cost\s+4/);
    expect(sw3).toMatch(/Cost\s+8/);
  });

  it('turns spanning tree on when a Cisco switch sets the priority', async () => {
    const built = customLab(
      [
        { name: 'SW1', model: 'Cisco-Catalyst-2960L' },
        { name: 'SW2', model: 'Cisco-Catalyst-2960L' },
      ],
      [{ from: 'SW1:GE0/0/1', to: 'SW2:GE0/0/1' }],
    );
    const set = await typeCommands(built, 'SW1', ['configure terminal', 'spanning-tree vlan 1 priority 4096', 'end']);
    expect(set.join('\n')).toContain('priority set to 4096');
    expect(device(built, 'SW1').stpEnabled).toBe(true);
    const shown = (await typeCommands(built, 'SW1', ['show spanning-tree'])).join('\n');
    expect(shown).not.toContain('disabled');
    expect(shown).toContain('VLAN0001');

    await typeCommands(built, 'SW2', ['configure terminal', 'spanning-tree vlan 1 priority 4096', 'end']);
    const claimed = await typeCommands(built, 'SW1', ['configure terminal', 'spanning-tree vlan 1 root primary', 'end']);
    expect(claimed.join('\n')).toContain('priority set to 24576');
    expect(claimed.join('\n')).toContain('Info: Spanning tree priority set to 24576.');
    expect(buildNetworkView(built.devices, built.cables).stpRoots).toEqual(['SW2']);
  });

  it('saves the Cisco spanning tree priority in the form the console accepts', async () => {
    const built = customLab([{ name: 'SW1', model: 'Cisco-Catalyst-2960L' }], []);
    await typeCommands(built, 'SW1', ['configure terminal', 'spanning-tree vlan 1 priority 4096', 'end']);
    const afterPriority = (await typeCommands(built, 'SW1', ['show running-config'])).join('\n');
    expect(afterPriority).toContain('spanning-tree vlan 1 priority 4096');
    expect(afterPriority).not.toContain('stp root secondary');

    await typeCommands(built, 'SW1', ['configure terminal', 'spanning-tree vlan 1 root primary', 'end']);
    const afterRoot = (await typeCommands(built, 'SW1', ['show running-config'])).join('\n');
    expect(afterRoot).toContain('spanning-tree vlan 1 priority 24576');
  });

  it('marks the higher port of a cable from a switch to itself as backup', async () => {
    const built = customLab(
      [{ name: 'SW1', model: 'Huawei-S5700-28TP' }],
      [{ from: 'SW1:GE0/0/2', to: 'SW1:GE0/0/10' }],
    );
    await typeCommands(built, 'SW1', ['system-view', 'stp enable', 'return']);
    const brief = await typeCommands(built, 'SW1', ['display stp brief']);
    expect(lineOf(brief, 'GE0/0/2')).toMatch(/DESI\s+FORWARDING/);
    expect(lineOf(brief, 'GE0/0/10')).toMatch(/BACK\s+DISCARDING/);
    expect(buildNetworkView(built.devices, built.cables).blockedPorts).toEqual(['SW1:GE0/0/10']);
  });

  it('restores the default spanning tree priority with the no and undo forms', async () => {
    const cisco = customLab([{ name: 'SW1', model: 'Cisco-Catalyst-2960L' }], []);
    await typeCommands(cisco, 'SW1', ['configure terminal', 'spanning-tree vlan 1 priority 4096', 'end']);
    await typeCommands(cisco, 'SW1', ['configure terminal', 'no spanning-tree vlan 1 priority', 'end']);
    expect(device(cisco, 'SW1').stpPriority).toBe(32768);

    const huawei = customLab([{ name: 'SW1', model: 'Huawei-S5700-28TP' }], []);
    await typeCommands(huawei, 'SW1', ['system-view', 'stp priority 4096', 'return']);
    expect(device(huawei, 'SW1').stpPriority).toBe(4096);
    expect(device(huawei, 'SW1').stpEnabled).toBe(true);
    await typeCommands(huawei, 'SW1', ['system-view', 'undo stp priority', 'undo stp enable', 'return']);
    expect(device(huawei, 'SW1').stpPriority).toBe(32768);
    expect(device(huawei, 'SW1').stpEnabled).toBe(false);
  });
});
