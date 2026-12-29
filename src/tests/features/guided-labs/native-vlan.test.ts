import { describe, expect, it } from 'vitest';
import { evaluateLab } from '../../../features/guided-labs/domain/criteria';
import { buildNetworkView } from '../../../features/guided-labs/domain/network';
import { deviceFactory } from '../../../store/slices/createTopologySlice';
import { buildLab, readLab, typeCommands } from './fixtures';
import type { NetworkCable, NetworkDevice } from '../../../types/NetworkTypes';

const device = (built: { devices: NetworkDevice[] }, host: string): NetworkDevice => {
  const found = built.devices.find((item) => item.hostname === host);
  if (!found) throw new Error(`no ${host}`);
  return found;
};

const cable = (a: NetworkDevice, ap: string, b: NetworkDevice, bp: string): NetworkCable => ({
  id: `${a.hostname}-${b.hostname}`,
  sourceDeviceId: a.id,
  sourcePortId: a.ports.find((port) => port.name === ap)!.id,
  targetDeviceId: b.id,
  targetPortId: b.ports.find((port) => port.name === bp)!.id,
  type: 'copper',
});

const failedTasks = (result: ReturnType<typeof evaluateLab>): string[] =>
  result.tasks.filter((task) => !task.pass).map((task) => task.taskId);

describe('native VLAN commands', () => {
  it('sets the trunk PVID with the VRP command', async () => {
    const sw = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 });
    sw.hostname = 'SW1';
    const built = { devices: [sw], cables: [] as NetworkCable[] };
    await typeCommands(built, 'SW1', [
      'system-view',
      'vlan 10',
      'quit',
      'interface GE0/0/24',
      'port link-type trunk',
      'port trunk pvid vlan 10',
    ]);
    const port = device(built, 'SW1').ports.find((item) => item.name === 'GE0/0/24');
    expect(port?.config.nativeVlan).toBe(10);
    expect(port?.config.vlan ?? 1).toBe(1);
  });

  it('sets the trunk native VLAN with the IOS command', async () => {
    const sw = deviceFactory('Cisco-Catalyst-2960L', { x: 0, y: 0 });
    sw.hostname = 'SW1';
    const built = { devices: [sw], cables: [] as NetworkCable[] };
    await typeCommands(built, 'SW1', [
      'configure terminal',
      'vlan 10',
      'exit',
      'interface GigabitEthernet0/0/24',
      'switchport mode trunk',
      'switchport trunk native vlan 10',
    ]);
    const port = device(built, 'SW1').ports.find((item) => item.name === 'GE0/0/24');
    expect(port?.config.nativeVlan).toBe(10);
    expect(port?.config.vlan ?? 1).toBe(1);
  });

  it('returns the VRP trunk PVID to VLAN 1', async () => {
    const sw = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 });
    sw.hostname = 'SW1';
    const built = { devices: [sw], cables: [] as NetworkCable[] };
    await typeCommands(built, 'SW1', [
      'system-view',
      'vlan 10',
      'quit',
      'interface GE0/0/24',
      'port link-type trunk',
      'port trunk pvid vlan 10',
      'undo port trunk pvid vlan',
    ]);
    expect(device(built, 'SW1').ports.find((item) => item.name === 'GE0/0/24')?.config.nativeVlan).toBe(1);
  });

  it('returns the IOS trunk native VLAN to VLAN 1', async () => {
    const sw = deviceFactory('Cisco-Catalyst-2960L', { x: 0, y: 0 });
    sw.hostname = 'SW1';
    const built = { devices: [sw], cables: [] as NetworkCable[] };
    await typeCommands(built, 'SW1', [
      'configure terminal',
      'vlan 10',
      'exit',
      'interface GigabitEthernet0/0/24',
      'switchport mode trunk',
      'switchport trunk native vlan 10',
      'no switchport trunk native vlan',
    ]);
    expect(device(built, 'SW1').ports.find((item) => item.name === 'GE0/0/24')?.config.nativeVlan).toBe(1);
  });
});

describe('native VLAN mismatch', () => {
  const pair = (leftNative: number, rightNative: number) => {
    const sw1 = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 });
    const sw2 = deviceFactory('Huawei-S5700-28TP', { x: 1, y: 0 });
    const pc1 = deviceFactory('PC', { x: 0, y: 1 });
    const pc2 = deviceFactory('PC', { x: 1, y: 1 });
    sw1.hostname = 'SW1';
    sw2.hostname = 'SW2';
    pc1.hostname = 'PC1';
    pc2.hostname = 'PC2';
    for (const sw of [sw1, sw2]) {
      sw.vlans = [1, 10];
      const access = sw.ports.find((port) => port.name === 'GE0/0/1')!;
      access.config.mode = 'access';
      access.config.vlan = 10;
      const trunk = sw.ports.find((port) => port.name === 'GE0/0/24')!;
      trunk.config.mode = 'trunk';
      trunk.config.allowedVlans = [10];
    }
    sw1.ports.find((port) => port.name === 'GE0/0/24')!.config.nativeVlan = leftNative;
    sw2.ports.find((port) => port.name === 'GE0/0/24')!.config.nativeVlan = rightNative;
    pc1.ports[0].config.ipAddress = '192.0.2.11';
    pc1.ports[0].config.subnetMask = 24;
    pc2.ports[0].config.ipAddress = '192.0.2.12';
    pc2.ports[0].config.subnetMask = 24;
    const cables = [
      cable(pc1, 'eth0', sw1, 'GE0/0/1'),
      cable(pc2, 'eth0', sw2, 'GE0/0/1'),
      cable(sw1, 'GE0/0/24', sw2, 'GE0/0/24'),
    ];
    for (const item of [sw1, sw2, pc1, pc2]) {
      for (const port of item.ports) {
        if (cables.some((link) => link.sourcePortId === port.id || link.targetPortId === port.id)) port.status = 'up';
      }
    }
    return { devices: [sw1, sw2, pc1, pc2], cables, pc1, pc2 };
  };

  it('lets untagged frames enter the native VLAN and blocks a ping when the ends differ', () => {
    const matched = pair(10, 10);
    expect(buildNetworkView(matched.devices, matched.cables).l2Reachable(matched.pc1, matched.pc2)).toBe(true);
    expect(buildNetworkView(matched.devices, matched.cables).ipReachable(matched.pc1, '192.0.2.12')).toBe(true);

    const mismatched = pair(10, 1);
    expect(buildNetworkView(mismatched.devices, mismatched.cables).l2Reachable(mismatched.pc1, mismatched.pc2)).toBe(false);
    expect(buildNetworkView(mismatched.devices, mismatched.cables).ipReachable(mismatched.pc1, '192.0.2.12')).toBe(false);
  });

  it('shows the native VLAN of each trunk in the display and show commands', async () => {
    const vrp = pair(10, 1);
    const left = (await typeCommands(vrp, 'SW1', ['display port vlan'])).join('\n');
    const right = (await typeCommands(vrp, 'SW2', ['display port vlan'])).join('\n');
    expect(left).toMatch(/GE0\/0\/24\s+trunk\s+10/);
    expect(right).toMatch(/GE0\/0\/24\s+trunk\s+1/);

    const ciscoLeft = deviceFactory('Cisco-Catalyst-2960L', { x: 0, y: 0 });
    const ciscoRight = deviceFactory('Cisco-Catalyst-2960L', { x: 1, y: 0 });
    ciscoLeft.hostname = 'SW1';
    ciscoRight.hostname = 'SW2';
    ciscoLeft.ports.find((port) => port.name === 'GE0/0/24')!.config.mode = 'trunk';
    ciscoLeft.ports.find((port) => port.name === 'GE0/0/24')!.config.nativeVlan = 10;
    ciscoRight.ports.find((port) => port.name === 'GE0/0/24')!.config.mode = 'trunk';
    ciscoRight.ports.find((port) => port.name === 'GE0/0/24')!.config.nativeVlan = 1;
    const cisco = { devices: [ciscoLeft, ciscoRight], cables: [] as NetworkCable[] };
    expect((await typeCommands(cisco, 'SW1', ['show interfaces trunk'])).join('\n')).toMatch(/GE0\/0\/24\s+trunk\s+10/);
    expect((await typeCommands(cisco, 'SW2', ['show interfaces trunk'])).join('\n')).toMatch(/GE0\/0\/24\s+trunk\s+1/);
  });

  it('keeps a ping working after an access port in VLAN 10 becomes a trunk', async () => {
    const sw1 = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 });
    const sw2 = deviceFactory('Huawei-S5700-28TP', { x: 1, y: 0 });
    const pc1 = deviceFactory('PC', { x: 0, y: 1 });
    const pc2 = deviceFactory('PC', { x: 1, y: 1 });
    sw1.hostname = 'SW1';
    sw2.hostname = 'SW2';
    pc1.hostname = 'PC1';
    pc2.hostname = 'PC2';
    pc1.ports[0].config.ipAddress = '192.0.2.11';
    pc1.ports[0].config.subnetMask = 24;
    pc2.ports[0].config.ipAddress = '192.0.2.12';
    pc2.ports[0].config.subnetMask = 24;
    const built = {
      devices: [sw1, sw2, pc1, pc2],
      cables: [
        cable(pc1, 'eth0', sw1, 'GE0/0/1'),
        cable(pc2, 'eth0', sw2, 'GE0/0/1'),
        cable(sw1, 'GE0/0/24', sw2, 'GE0/0/24'),
      ],
    };
    for (const item of built.devices) {
      for (const port of item.ports) {
        if (built.cables.some((link) => link.sourcePortId === port.id || link.targetPortId === port.id)) port.status = 'up';
      }
    }
    await typeCommands(built, 'SW1', [
      'system-view',
      'vlan 10',
      'quit',
      'interface GE0/0/1',
      'port link-type access',
      'port default vlan 10',
      'quit',
      'interface GE0/0/24',
      'port default vlan 10',
      'port link-type trunk',
      'port trunk allow-pass vlan 10',
      'return',
    ]);
    await typeCommands(built, 'SW2', [
      'system-view',
      'vlan 10',
      'quit',
      'interface GE0/0/1',
      'port link-type access',
      'port default vlan 10',
      'quit',
      'interface GE0/0/24',
      'port link-type trunk',
      'port trunk allow-pass vlan 10',
      'return',
    ]);
    const trunk = device(built, 'SW1').ports.find((port) => port.name === 'GE0/0/24');
    expect(trunk?.config.mode).toBe('trunk');
    expect(trunk?.config.vlan).toBe(10);
    expect(trunk?.config.nativeVlan ?? 1).toBe(1);
    expect((await typeCommands(built, 'SW1', ['display port vlan'])).join('\n')).toMatch(/GE0\/0\/24\s+trunk\s+1/);
    expect(buildNetworkView(built.devices, built.cables).ipReachable(device(built, 'PC1'), '192.0.2.12')).toBe(true);

    const cisco1 = deviceFactory('Cisco-Catalyst-2960L', { x: 0, y: 0 });
    const cisco2 = deviceFactory('Cisco-Catalyst-2960L', { x: 1, y: 0 });
    const cpc1 = deviceFactory('PC', { x: 0, y: 1 });
    const cpc2 = deviceFactory('PC', { x: 1, y: 1 });
    cisco1.hostname = 'SW1';
    cisco2.hostname = 'SW2';
    cpc1.hostname = 'PC1';
    cpc2.hostname = 'PC2';
    cpc1.ports[0].config.ipAddress = '192.0.2.11';
    cpc1.ports[0].config.subnetMask = 24;
    cpc2.ports[0].config.ipAddress = '192.0.2.12';
    cpc2.ports[0].config.subnetMask = 24;
    const cisco = {
      devices: [cisco1, cisco2, cpc1, cpc2],
      cables: [
        cable(cpc1, 'eth0', cisco1, 'GE0/0/1'),
        cable(cpc2, 'eth0', cisco2, 'GE0/0/1'),
        cable(cisco1, 'GE0/0/24', cisco2, 'GE0/0/24'),
      ],
    };
    for (const item of cisco.devices) {
      for (const port of item.ports) {
        if (cisco.cables.some((link) => link.sourcePortId === port.id || link.targetPortId === port.id)) port.status = 'up';
      }
    }
    await typeCommands(cisco, 'SW1', [
      'configure terminal',
      'vlan 10',
      'exit',
      'interface GigabitEthernet0/0/1',
      'switchport mode access',
      'switchport access vlan 10',
      'exit',
      'interface GigabitEthernet0/0/24',
      'switchport access vlan 10',
      'switchport mode trunk',
      'switchport trunk allowed vlan 10',
      'end',
    ]);
    await typeCommands(cisco, 'SW2', [
      'configure terminal',
      'vlan 10',
      'exit',
      'interface GigabitEthernet0/0/1',
      'switchport mode access',
      'switchport access vlan 10',
      'exit',
      'interface GigabitEthernet0/0/24',
      'switchport mode trunk',
      'switchport trunk allowed vlan 10',
      'end',
    ]);
    expect(device(cisco, 'SW1').ports.find((port) => port.name === 'GE0/0/24')?.config.nativeVlan ?? 1).toBe(1);
    expect((await typeCommands(cisco, 'SW1', ['show interfaces trunk'])).join('\n')).toMatch(/GE0\/0\/24\s+trunk\s+1/);
    expect(buildNetworkView(cisco.devices, cisco.cables).ipReachable(device(cisco, 'PC1'), '192.0.2.12')).toBe(true);
  });

  it('starts the lab with every task unsolved and passes after the native VLANs match', async () => {
    const lab = readLab('troubleshoot-native-vlan');
    const built = buildLab(lab);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([
      'match-the-native-vlan',
      'ping-across-the-trunk',
    ]);
    expect(device(built, 'SW1').ports.find((port) => port.name === 'GE0/0/24')?.config.nativeVlan).toBe(10);
    expect(device(built, 'SW2').ports.find((port) => port.name === 'GE0/0/24')?.config.nativeVlan).toBe(1);
    await typeCommands(built, 'SW2', ['system-view', 'interface GE0/0/24', 'port trunk pvid vlan 10']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
    expect(buildNetworkView(built.devices, built.cables).l2Reachable(device(built, 'PC1'), device(built, 'PC2'))).toBe(true);
    expect(buildNetworkView(built.devices, built.cables).ipReachable(device(built, 'PC1'), '192.0.2.12')).toBe(true);
  });

  it('does not pass the lab when PC2 is moved to VLAN 1', async () => {
    const lab = readLab('troubleshoot-native-vlan');
    const built = buildLab(lab);
    await typeCommands(built, 'SW2', ['system-view', 'interface GE0/0/1', 'port default vlan 1']);
    expect(evaluateLab(lab, built.devices, built.cables).pass).toBe(false);
    expect(device(built, 'SW2').ports.find((port) => port.name === 'GE0/0/24')?.config.nativeVlan).toBe(1);
  });

  it('reports the native VLAN mismatch of the lab and stays quiet after access VLAN 10 becomes a trunk', async () => {
    const { diagnoseTopology } = await import('../../../features/diagnostics/domain/analyzeTopology');
    const lab = readLab('troubleshoot-native-vlan');
    const built = buildLab(lab);
    const start = diagnoseTopology(built.devices, built.cables);
    expect(start.findings.map((finding) => finding.code)).toContain('native-vlan-mismatch');

    const sw1 = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 });
    const sw2 = deviceFactory('Huawei-S5700-28TP', { x: 1, y: 0 });
    const pc1 = deviceFactory('PC', { x: 0, y: 1 });
    const pc2 = deviceFactory('PC', { x: 1, y: 1 });
    sw1.hostname = 'SW1';
    sw2.hostname = 'SW2';
    pc1.hostname = 'PC1';
    pc2.hostname = 'PC2';
    pc1.ports[0].config.ipAddress = '192.0.2.11';
    pc1.ports[0].config.subnetMask = 24;
    pc2.ports[0].config.ipAddress = '192.0.2.12';
    pc2.ports[0].config.subnetMask = 24;
    const pair = {
      devices: [sw1, sw2, pc1, pc2],
      cables: [
        cable(pc1, 'eth0', sw1, 'GE0/0/1'),
        cable(pc2, 'eth0', sw2, 'GE0/0/1'),
        cable(sw1, 'GE0/0/24', sw2, 'GE0/0/24'),
      ],
    };
    for (const item of pair.devices) {
      for (const port of item.ports) {
        if (pair.cables.some((link) => link.sourcePortId === port.id || link.targetPortId === port.id)) port.status = 'up';
      }
    }
    await typeCommands(pair, 'SW1', [
      'system-view', 'vlan 10', 'quit',
      'interface GE0/0/1', 'port link-type access', 'port default vlan 10', 'quit',
      'interface GE0/0/24', 'port default vlan 10', 'port link-type trunk', 'port trunk allow-pass vlan 10', 'return',
    ]);
    await typeCommands(pair, 'SW2', [
      'system-view', 'vlan 10', 'quit',
      'interface GE0/0/1', 'port link-type access', 'port default vlan 10', 'quit',
      'interface GE0/0/24', 'port link-type trunk', 'port trunk allow-pass vlan 10', 'return',
    ]);
    expect(buildNetworkView(pair.devices, pair.cables).ipReachable(device(pair, 'PC1'), '192.0.2.12')).toBe(true);
    expect(diagnoseTopology(pair.devices, pair.cables).findings.map((finding) => finding.code)).not.toContain('native-vlan-mismatch');
  });

  it('keeps a ping working when the hybrid uplink uses default VLAN 10', async () => {
    const sw1 = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 });
    const sw2 = deviceFactory('Huawei-S5700-28TP', { x: 1, y: 0 });
    const pc1 = deviceFactory('PC', { x: 0, y: 1 });
    const pc2 = deviceFactory('PC', { x: 1, y: 1 });
    sw1.hostname = 'SW1';
    sw2.hostname = 'SW2';
    pc1.hostname = 'PC1';
    pc2.hostname = 'PC2';
    pc1.ports[0].config.ipAddress = '192.0.2.11';
    pc1.ports[0].config.subnetMask = 24;
    pc2.ports[0].config.ipAddress = '192.0.2.12';
    pc2.ports[0].config.subnetMask = 24;
    const built = {
      devices: [sw1, sw2, pc1, pc2],
      cables: [
        cable(pc1, 'eth0', sw1, 'GE0/0/1'),
        cable(pc2, 'eth0', sw2, 'GE0/0/1'),
        cable(sw1, 'GE0/0/24', sw2, 'GE0/0/24'),
      ],
    };
    for (const item of built.devices) {
      for (const port of item.ports) {
        if (built.cables.some((link) => link.sourcePortId === port.id || link.targetPortId === port.id)) port.status = 'up';
      }
    }
    for (const sw of ['SW1', 'SW2']) {
      await typeCommands(built, sw, [
        'system-view', 'vlan 10', 'quit',
        'interface GE0/0/1', 'port link-type access', 'port default vlan 10', 'quit',
        'interface GE0/0/24', 'port link-type hybrid', 'port default vlan 10', 'return',
      ]);
    }
    expect(device(built, 'SW1').ports.find((port) => port.name === 'GE0/0/24')?.config.nativeVlan).toBe(10);
    expect((await typeCommands(built, 'SW1', ['display port vlan'])).join('\n')).toMatch(/GE0\/0\/24\s+hybrid\s+10/);
    expect(buildNetworkView(built.devices, built.cables).ipReachable(device(built, 'PC1'), '192.0.2.12')).toBe(true);

    for (const sw of ['SW1', 'SW2']) {
      const saved = device(built, sw).ports.find((port) => port.name === 'GE0/0/24')!;
      delete saved.config.nativeVlan;
      saved.config.vlan = 10;
    }
    expect((await typeCommands(built, 'SW1', ['display port vlan'])).join('\n')).toMatch(/GE0\/0\/24\s+hybrid\s+10/);
    expect(buildNetworkView(built.devices, built.cables).ipReachable(device(built, 'PC1'), '192.0.2.12')).toBe(true);
  });

  it('shows and saves the native VLAN of a trunk in the inspector field', async () => {
    const { inspectorVlanPatch, portPvidField } = await import('../../../utils/linkState');
    const sw = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 });
    sw.hostname = 'SW1';
    const built = { devices: [sw], cables: [] as NetworkCable[] };
    await typeCommands(built, 'SW1', [
      'system-view', 'vlan 10', 'quit',
      'interface GE0/0/24', 'port link-type trunk', 'port trunk pvid vlan 10',
    ]);
    const trunk = device(built, 'SW1').ports.find((port) => port.name === 'GE0/0/24')!;
    expect(portPvidField(trunk)).toBe(10);
    expect(inspectorVlanPatch('trunk', 20)).toEqual({ nativeVlan: 20 });
    expect(inspectorVlanPatch('access', 10)).toEqual({ vlan: 10 });
    trunk.config = { ...trunk.config, ...inspectorVlanPatch('trunk', 20) };
    expect(trunk.config.nativeVlan).toBe(20);
    expect(trunk.config.vlan ?? 1).toBe(1);
  });
});
