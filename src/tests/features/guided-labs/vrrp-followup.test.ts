import { describe, expect, it } from 'vitest';
import { buildNetworkView } from '../../../features/guided-labs/domain/network';
import { deviceFactory } from '../../../store/slices/createTopologySlice';
import type { NetworkCable, NetworkDevice } from '../../../types/NetworkTypes';
import { buildLab, readLab, typeCommands } from './fixtures';

const deviceNamed = (devices: readonly NetworkDevice[], hostname: string): NetworkDevice => {
  const device = devices.find((item) => item.hostname === hostname);
  if (!device) throw new Error(`missing ${hostname}`);
  return device;
};

const portNamed = (device: NetworkDevice, name: string) => {
  const port = device.ports.find((item) => item.name === name);
  if (!port) throw new Error(`missing ${device.hostname} ${name}`);
  return port;
};

const cable = (id: string, a: NetworkDevice, aPort: string, b: NetworkDevice, bPort: string): NetworkCable => {
  const left = portNamed(a, aPort);
  const right = portNamed(b, bPort);
  left.status = 'up';
  left.connectedCableId = id;
  right.status = 'up';
  right.connectedCableId = id;
  return {
    id,
    type: 'copper',
    sourceDeviceId: a.id,
    sourcePortId: left.id,
    targetDeviceId: b.id,
    targetPortId: right.id,
  };
};

describe('VRRP election and VLAN reach', () => {
  it('elects a master only among switches that share the VLAN', async () => {
    const lab = readLab('vrrp-gateway');
    const built = buildLab(lab);
    await typeCommands(built, 'SW3', [
      'system-view',
      'vlan batch 10 20',
      'interface GE0/0/1',
      'port link-type access',
      'port default vlan 10',
      'quit',
      'interface GE0/0/2',
      'port link-type access',
      'port default vlan 20',
      'quit',
      'interface GE0/0/23',
      'port link-type trunk',
      'port trunk allow-pass vlan 10 20',
      'quit',
      'interface GE0/0/24',
      'port link-type trunk',
      'port trunk allow-pass vlan 10 20',
      'return',
    ]);
    await typeCommands(built, 'SW1', [
      'system-view',
      'vlan batch 10 20',
      'interface GE0/0/1',
      'port link-type trunk',
      'port trunk allow-pass vlan 10 20',
      'quit',
      'interface vlanif10',
      'ip address 192.0.2.2 24',
      'vrrp vrid 1 virtual-ip 192.0.2.1',
      'vrrp vrid 1 priority 120',
      'quit',
      'interface vlanif20',
      'ip address 198.51.100.2 24',
      'vrrp vrid 1 virtual-ip 198.51.100.1',
      'vrrp vrid 1 priority 120',
      'return',
    ]);
    await typeCommands(built, 'SW2', [
      'system-view',
      'vlan batch 10 20',
      'interface GE0/0/1',
      'port link-type trunk',
      'port trunk allow-pass vlan 10 20',
      'quit',
      'interface vlanif10',
      'ip address 192.0.2.3 24',
      'vrrp vrid 1 virtual-ip 192.0.2.1',
      'quit',
      'interface vlanif20',
      'ip address 198.51.100.3 24',
      'vrrp vrid 1 virtual-ip 198.51.100.1',
      'return',
    ]);
    await typeCommands(built, 'PC1', ['ip set 192.0.2.10 24 192.0.2.1']);

    let next = 0;
    const ids = () => {
      next += 1;
      return `island-${next}`;
    };
    const sw4 = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 }, { ids, random: () => 0.5 });
    const sw5 = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 }, { ids, random: () => 0.5 });
    sw4.hostname = 'SW4';
    sw5.hostname = 'SW5';
    built.devices.push(sw4, sw5);
    built.cables.push(cable('island-link', sw4, 'GE0/0/1', sw5, 'GE0/0/1'));
    await typeCommands(built, 'SW4', [
      'system-view',
      'vlan 10',
      'quit',
      'interface GE0/0/1',
      'port link-type trunk',
      'port trunk allow-pass vlan 10',
      'quit',
      'interface vlanif10',
      'ip address 192.0.2.4 24',
      'vrrp vrid 1 virtual-ip 192.0.2.1',
      'vrrp vrid 1 priority 130',
      'return',
    ]);
    await typeCommands(built, 'SW5', [
      'system-view',
      'vlan 10',
      'quit',
      'interface GE0/0/1',
      'port link-type trunk',
      'port trunk allow-pass vlan 10',
      'return',
    ]);

    const view = buildNetworkView(built.devices, built.cables);
    expect(view.ipReachable(deviceNamed(built.devices, 'PC1'), '192.0.2.1')).toBe(true);
  });

  it('does not carry a VLAN across a port that spanning tree blocks', async () => {
    let next = 0;
    const ids = () => {
      next += 1;
      return `stp-${next}`;
    };
    const sw1 = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 }, { ids, random: () => 0.5 });
    const sw2 = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 }, { ids, random: () => 0.5 });
    const pc = deviceFactory('PC', { x: 0, y: 0 }, { ids, random: () => 0.5 });
    sw1.hostname = 'SW1';
    sw2.hostname = 'SW2';
    pc.hostname = 'PC1';
    const devices = [sw1, sw2, pc];
    const cables = [
      cable('spare', sw1, 'GE0/0/1', sw2, 'GE0/0/1'),
      cable('vlan10', sw1, 'GE0/0/2', sw2, 'GE0/0/2'),
      cable('host', pc, 'eth0', sw1, 'GE0/0/3'),
    ];
    const built = { devices, cables };
    await typeCommands(built, 'SW1', [
      'system-view',
      'vlan batch 10 20',
      'interface GE0/0/1',
      'port link-type access',
      'port default vlan 20',
      'quit',
      'interface GE0/0/2',
      'port link-type access',
      'port default vlan 10',
      'quit',
      'interface GE0/0/3',
      'port link-type access',
      'port default vlan 10',
      'return',
    ]);
    await typeCommands(built, 'SW2', [
      'system-view',
      'vlan batch 10 20',
      'interface GE0/0/1',
      'port link-type access',
      'port default vlan 20',
      'quit',
      'interface GE0/0/2',
      'port link-type access',
      'port default vlan 10',
      'quit',
      'interface vlanif10',
      'ip address 192.0.2.2 24',
      'return',
    ]);
    await typeCommands(built, 'PC1', ['ip set 192.0.2.10 24 192.0.2.2']);

    const before = buildNetworkView(built.devices, built.cables);
    expect(before.blockedPorts).toEqual([]);
    expect(before.ipReachable(deviceNamed(built.devices, 'PC1'), '192.0.2.2')).toBe(true);

    await typeCommands(built, 'SW1', ['system-view', 'stp enable', 'return']);
    await typeCommands(built, 'SW2', ['system-view', 'stp enable', 'stp root primary', 'return']);

    const view = buildNetworkView(built.devices, built.cables);
    expect(view.blockedPorts).toEqual(['SW1:GE0/0/2']);
    expect(view.ipReachable(deviceNamed(built.devices, 'PC1'), '192.0.2.2')).toBe(false);
  });
});
