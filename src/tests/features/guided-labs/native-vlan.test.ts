import { describe, expect, it } from 'vitest';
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
    expect(device(built, 'SW1').ports.find((port) => port.name === 'GE0/0/24')?.config.vlan).toBe(10);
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
    expect(device(built, 'SW1').ports.find((port) => port.name === 'GE0/0/24')?.config.vlan).toBe(10);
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
    sw1.ports.find((port) => port.name === 'GE0/0/24')!.config.vlan = leftNative;
    sw2.ports.find((port) => port.name === 'GE0/0/24')!.config.vlan = rightNative;
    pc1.ports[0].config.ipAddress = '192.0.2.11';
    pc1.ports[0].config.subnetMask = 24;
    pc2.ports[0].config.ipAddress = '192.0.2.12';
    pc2.ports[0].config.subnetMask = 24;
    const cables = [
      cable(pc1, 'eth0', sw1, 'GE0/0/1'),
      cable(pc2, 'eth0', sw2, 'GE0/0/1'),
      cable(sw1, 'GE0/0/24', sw2, 'GE0/0/24'),
    ];
    for (const device of [sw1, sw2, pc1, pc2]) {
      for (const port of device.ports) {
        if (cables.some((item) => item.sourcePortId === port.id || item.targetPortId === port.id)) port.status = 'up';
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
    ciscoLeft.ports.find((port) => port.name === 'GE0/0/24')!.config.vlan = 10;
    ciscoRight.ports.find((port) => port.name === 'GE0/0/24')!.config.mode = 'trunk';
    ciscoRight.ports.find((port) => port.name === 'GE0/0/24')!.config.vlan = 1;
    const cisco = { devices: [ciscoLeft, ciscoRight], cables: [] as NetworkCable[] };
    expect((await typeCommands(cisco, 'SW1', ['show interfaces trunk'])).join('\n')).toMatch(/GE0\/0\/24\s+trunk\s+10/);
    expect((await typeCommands(cisco, 'SW2', ['show interfaces trunk'])).join('\n')).toMatch(/GE0\/0\/24\s+trunk\s+1/);
  });

  it('starts the lab with a mismatch and passes after the native VLANs match', async () => {
    const lab = readLab('troubleshoot-native-vlan');
    const built = buildLab(lab);
    const pc1 = device(built, 'PC1');
    const pc2 = device(built, 'PC2');
    expect(buildNetworkView(built.devices, built.cables).l2Reachable(pc1, pc2)).toBe(false);
    await typeCommands(built, 'SW2', ['system-view', 'interface GE0/0/24', 'port trunk pvid vlan 10']);
    expect(buildNetworkView(built.devices, built.cables).l2Reachable(device(built, 'PC1'), device(built, 'PC2'))).toBe(true);
    expect(buildNetworkView(built.devices, built.cables).ipReachable(device(built, 'PC1'), '192.0.2.12')).toBe(true);
  });
});
