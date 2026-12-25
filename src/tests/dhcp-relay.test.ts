import { describe, expect, it } from 'vitest';
import { buildNetworkView } from '../features/guided-labs/domain/network';
import { evaluateLab } from '../features/guided-labs/domain/criteria';
import { deviceFactory } from '../store/slices/createTopologySlice';
import { buildLab, readLab, solve, typeCommands } from './features/guided-labs/fixtures';
import type { NetworkCable, NetworkDevice } from '../types/NetworkTypes';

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

const markUp = (devices: NetworkDevice[], cables: NetworkCable[]): void => {
  for (const item of devices) {
    for (const port of item.ports) {
      const link = cables.find((cable) => cable.sourcePortId === port.id || cable.targetPortId === port.id);
      if (!link) continue;
      port.status = 'up';
      port.connectedCableId = link.id;
    }
  }
};

const vrpPair = () => {
  const sw = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 });
  const router = deviceFactory('Huawei-AR617', { x: 1, y: 0 });
  const pc = deviceFactory('PC', { x: 0, y: 1 });
  sw.hostname = 'SW1';
  router.hostname = 'R1';
  pc.hostname = 'PC1';
  const cables = [cable(pc, 'eth0', sw, 'GE0/0/1'), cable(router, 'GE0/0/0', sw, 'GE0/0/2')];
  const devices = [sw, router, pc];
  markUp(devices, cables);
  return { devices, cables };
};

const iosPair = () => {
  const sw = deviceFactory('Cisco-Catalyst-9300', { x: 0, y: 0 });
  const router = deviceFactory('Cisco-ISR-4321', { x: 1, y: 0 });
  const pc = deviceFactory('PC', { x: 0, y: 1 });
  sw.hostname = 'SW1';
  router.hostname = 'R1';
  pc.hostname = 'PC1';
  const cables = [cable(pc, 'eth0', sw, 'GE0/0/1'), cable(router, 'GE0/0/0', sw, 'GE0/0/2')];
  const devices = [sw, router, pc];
  markUp(devices, cables);
  return { devices, cables };
};

const VRP_BASE = {
  SW1: [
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
    'interface vlanif10',
    'ip address 192.0.2.1 24',
    'quit',
    'interface vlanif20',
    'ip address 198.51.100.1 24',
    'quit',
  ],
  R1: [
    'system-view',
    'interface GE0/0/0',
    'ip address 198.51.100.2 24',
    'quit',
    'dhcp enable',
    'ip pool CLIENTS',
    'network 192.0.2.0 mask 255.255.255.0',
    'gateway-list 192.0.2.1',
    'quit',
  ],
};

const VRP_ROUTE = ['ip route-static 192.0.2.0 24 198.51.100.1', 'return'];
const VRP_RELAY = [
  'dhcp enable',
  'interface vlanif10',
  'dhcp select relay',
  'dhcp relay server-ip 198.51.100.2',
  'return',
];

const failedTasks = (result: ReturnType<typeof evaluateLab>): string[] =>
  result.tasks.filter((task) => !task.pass).map((task) => task.taskId);

describe('DHCP relay commands', () => {
  it('sets relay on a VLAN interface with the VRP commands', async () => {
    const built = vrpPair();
    await typeCommands(built, 'SW1', [
      'system-view',
      'vlan batch 10',
      'dhcp enable',
      'interface vlanif10',
      'dhcp select relay',
      'dhcp relay server-ip 198.51.100.2',
    ]);
    const vlanif = device(built, 'SW1').vlanifs?.find((item) => item.vlanId === 10);
    expect(vlanif?.dhcpSelect).toBe('relay');
    expect(vlanif?.relayServers).toEqual(['198.51.100.2']);
  });

  it('sets a helper address on a VLAN interface with the IOS command', async () => {
    const built = iosPair();
    await typeCommands(built, 'SW1', [
      'configure terminal',
      'vlan 10',
      'exit',
      'interface vlan 10',
      'ip address 192.0.2.1 255.255.255.0',
      'ip helper-address 198.51.100.2',
    ]);
    const vlanif = device(built, 'SW1').vlanifs?.find((item) => item.vlanId === 10);
    expect(vlanif?.helperAddresses).toEqual(['198.51.100.2']);
  });
});

describe('DHCP relay between VLANs', () => {
  it('gives the PC an address when the relay and the return route exist', async () => {
    const built = vrpPair();
    await typeCommands(built, 'SW1', [...VRP_BASE.SW1, ...VRP_RELAY]);
    await typeCommands(built, 'R1', [...VRP_BASE.R1, ...VRP_ROUTE]);
    const lease = (await typeCommands(built, 'PC1', ['dhclient'])).join('\n');
    expect(lease).toContain('DHCP ACK: 192.0.2.2/24');
    expect(device(built, 'PC1').ports[0].config.ipAddress).toBe('192.0.2.2');
    expect(buildNetworkView(built.devices, built.cables).ipReachable(device(built, 'PC1'), '192.0.2.1')).toBe(true);
  });

  it('gives no address when the gateway does not relay', async () => {
    const built = vrpPair();
    await typeCommands(built, 'SW1', [...VRP_BASE.SW1, 'return']);
    await typeCommands(built, 'R1', [...VRP_BASE.R1, ...VRP_ROUTE]);
    expect((await typeCommands(built, 'PC1', ['dhclient'])).join('\n')).toContain('No DHCP server.');
    expect(device(built, 'PC1').ports[0].config.ipAddress).toBeUndefined();
  });

  it('gives no address when the relay names the wrong server', async () => {
    const built = vrpPair();
    await typeCommands(built, 'SW1', [
      ...VRP_BASE.SW1,
      'dhcp enable',
      'interface vlanif10',
      'dhcp select relay',
      'dhcp relay server-ip 198.51.100.9',
      'return',
    ]);
    await typeCommands(built, 'R1', [...VRP_BASE.R1, ...VRP_ROUTE]);
    expect((await typeCommands(built, 'PC1', ['dhclient'])).join('\n')).toContain('No DHCP server.');
    expect(device(built, 'PC1').ports[0].config.ipAddress).toBeUndefined();
  });

  it('gives no address when the server has no route back', async () => {
    const built = vrpPair();
    await typeCommands(built, 'SW1', [...VRP_BASE.SW1, ...VRP_RELAY]);
    await typeCommands(built, 'R1', [...VRP_BASE.R1, 'return']);
    expect((await typeCommands(built, 'PC1', ['dhclient'])).join('\n')).toContain('No DHCP server.');
    expect(device(built, 'PC1').ports[0].config.ipAddress).toBeUndefined();
  });

  it('gives the PC an address with the IOS helper command', async () => {
    const built = iosPair();
    await typeCommands(built, 'SW1', [
      'configure terminal',
      'vlan 10',
      'exit',
      'vlan 20',
      'exit',
      'interface GigabitEthernet0/0/1',
      'switchport mode access',
      'switchport access vlan 10',
      'exit',
      'interface GigabitEthernet0/0/2',
      'switchport mode access',
      'switchport access vlan 20',
      'exit',
      'interface vlan 10',
      'ip address 192.0.2.1 255.255.255.0',
      'no shutdown',
      'ip helper-address 198.51.100.2',
      'exit',
      'interface vlan 20',
      'ip address 198.51.100.1 255.255.255.0',
      'no shutdown',
      'end',
    ]);
    await typeCommands(built, 'R1', [
      'configure terminal',
      'interface GigabitEthernet0/0/0',
      'ip address 198.51.100.2 255.255.255.0',
      'no shutdown',
      'exit',
      'service dhcp',
      'ip dhcp pool CLIENTS',
      'network 192.0.2.0 255.255.255.0',
      'default-router 192.0.2.1',
      'exit',
      'ip route 192.0.2.0 255.255.255.0 198.51.100.1',
      'end',
    ]);
    const lease = (await typeCommands(built, 'PC1', ['dhclient'])).join('\n');
    expect(lease).toContain('DHCP ACK:');
    expect(device(built, 'PC1').ports[0].config.ipAddress).toMatch(/^192\.0\.2\./);
  });
});

describe('lab: DHCP relay between VLANs', () => {
  const lab = readLab('dhcp-relay-between-vlans');

  it('is unsolved at the start', () => {
    const built = buildLab(lab);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([
      'create-gateways',
      'relay-the-requests',
      'ping-the-gateway',
    ]);
  });

  it('passes after the gateways, the pool, the relay and the lease', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });
});
