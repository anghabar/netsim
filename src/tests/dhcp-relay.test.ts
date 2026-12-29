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

describe('DHCP relay corrections', () => {
  it('does not lease the gateway address when the pool has no gateway', async () => {
    const built = vrpPair();
    await typeCommands(built, 'SW1', [...VRP_BASE.SW1, ...VRP_RELAY]);
    await typeCommands(built, 'R1', [
      'system-view',
      'interface GE0/0/0',
      'ip address 198.51.100.2 24',
      'quit',
      'dhcp enable',
      'ip pool CLIENTS',
      'network 192.0.2.0 mask 255.255.255.0',
      'quit',
      ...VRP_ROUTE,
    ]);
    const lease = (await typeCommands(built, 'PC1', ['dhclient'])).join('\n');
    expect(lease).toContain('DHCP ACK:');
    expect(device(built, 'PC1').ports[0].config.ipAddress).not.toBe('192.0.2.1');
    expect(device(built, 'PC1').ports[0].config.ipAddress).toMatch(/^192\.0\.2\./);
  });

  it('relays a request that crosses an access switch before the router', async () => {
    const sw = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 });
    const relay = deviceFactory('Huawei-AR617', { x: 1, y: 0 });
    const server = deviceFactory('Huawei-AR617', { x: 2, y: 0 });
    const pc = deviceFactory('PC', { x: 0, y: 1 });
    sw.hostname = 'SW1';
    relay.hostname = 'R1';
    server.hostname = 'R2';
    pc.hostname = 'PC1';
    const cables = [
      cable(pc, 'eth0', sw, 'GE0/0/1'),
      cable(relay, 'GE0/0/0', sw, 'GE0/0/2'),
      cable(relay, 'GE0/0/1', server, 'GE0/0/0'),
    ];
    const built = { devices: [sw, relay, server, pc], cables };
    markUp(built.devices, cables);
    await typeCommands(built, 'SW1', [
      'system-view',
      'vlan 10',
      'quit',
      'interface GE0/0/1',
      'port link-type access',
      'port default vlan 10',
      'quit',
      'interface GE0/0/2',
      'port link-type access',
      'port default vlan 10',
      'return',
    ]);
    await typeCommands(built, 'R1', [
      'system-view',
      'interface GE0/0/0',
      'ip address 192.0.2.1 24',
      'quit',
      'interface GE0/0/1',
      'ip address 198.51.100.1 24',
      'quit',
      'dhcp enable',
      'interface GE0/0/0',
      'dhcp select relay',
      'dhcp relay server-ip 198.51.100.2',
      'return',
    ]);
    await typeCommands(built, 'R2', [
      'system-view',
      'interface GE0/0/0',
      'ip address 198.51.100.2 24',
      'quit',
      'dhcp enable',
      'ip pool CLIENTS',
      'network 192.0.2.0 mask 255.255.255.0',
      'gateway-list 192.0.2.1',
      'quit',
      'ip route-static 192.0.2.0 24 198.51.100.1',
      'return',
    ]);
    const lease = (await typeCommands(built, 'PC1', ['dhclient'])).join('\n');
    expect(lease).toContain('DHCP ACK:');
    expect(device(built, 'PC1').ports[0].config.ipAddress).toMatch(/^192\.0\.2\./);
    expect(device(built, 'PC1').ports[0].config.ipAddress).not.toBe('192.0.2.1');
  });

  it('relays a request on a router subinterface', async () => {
    const sw = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 });
    const relay = deviceFactory('Huawei-AR617', { x: 1, y: 0 });
    const server = deviceFactory('Huawei-AR617', { x: 2, y: 0 });
    const pc = deviceFactory('PC', { x: 0, y: 1 });
    sw.hostname = 'SW1';
    relay.hostname = 'R1';
    server.hostname = 'R2';
    pc.hostname = 'PC1';
    const cables = [
      cable(pc, 'eth0', sw, 'GE0/0/1'),
      cable(sw, 'GE0/0/24', relay, 'GE0/0/0'),
      cable(server, 'GE0/0/0', sw, 'GE0/0/2'),
    ];
    const built = { devices: [sw, relay, server, pc], cables };
    markUp(built.devices, cables);
    await typeCommands(built, 'SW1', [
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
      'interface GE0/0/24',
      'port link-type trunk',
      'port trunk allow-pass vlan 10 20',
      'return',
    ]);
    await typeCommands(built, 'R1', [
      'system-view',
      'interface GE0/0/0.10',
      'dot1q termination vid 10',
      'ip address 192.0.2.1 24',
      'quit',
      'interface GE0/0/0.20',
      'dot1q termination vid 20',
      'ip address 198.51.100.1 24',
      'quit',
      'dhcp enable',
      'interface GE0/0/0.10',
      'dhcp select relay',
      'dhcp relay server-ip 198.51.100.2',
      'return',
    ]);
    await typeCommands(built, 'R2', [
      'system-view',
      'interface GE0/0/0',
      'ip address 198.51.100.2 24',
      'quit',
      'dhcp enable',
      'ip pool CLIENTS',
      'network 192.0.2.0 mask 255.255.255.0',
      'gateway-list 192.0.2.1',
      'quit',
      'ip route-static 192.0.2.0 24 198.51.100.1',
      'return',
    ]);
    const lease = (await typeCommands(built, 'PC1', ['dhclient'])).join('\n');
    expect(lease).toContain('DHCP ACK:');
    expect(device(built, 'PC1').ports[0].config.ipAddress).toMatch(/^192\.0\.2\./);
  });

  it('removes the VRP relay settings', async () => {
    const built = vrpPair();
    await typeCommands(built, 'SW1', [
      'system-view',
      'vlan batch 10',
      'dhcp enable',
      'interface vlanif10',
      'dhcp select relay',
      'dhcp relay server-ip 198.51.100.2',
      'undo dhcp relay server-ip',
      'undo dhcp select relay',
    ]);
    const vlanif = device(built, 'SW1').vlanifs?.find((item) => item.vlanId === 10);
    expect(vlanif?.relayServers ?? []).toEqual([]);
    expect(vlanif?.dhcpSelect).toBeUndefined();
  });

  it('removes the IOS helper address', async () => {
    const built = iosPair();
    await typeCommands(built, 'SW1', [
      'configure terminal',
      'vlan 10',
      'exit',
      'interface vlan 10',
      'ip address 192.0.2.1 255.255.255.0',
      'ip helper-address 198.51.100.2',
      'no ip helper-address',
    ]);
    const vlanif = device(built, 'SW1').vlanifs?.find((item) => item.vlanId === 10);
    expect(vlanif?.helperAddresses ?? []).toEqual([]);
  });

  it('does not lease the VRRP virtual address when the pool has no gateway', async () => {
    const built = vrpPair();
    await typeCommands(built, 'SW1', [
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
      'ip address 192.0.2.2 24',
      'vrrp vrid 1 virtual-ip 192.0.2.1',
      'quit',
      'interface vlanif20',
      'ip address 198.51.100.1 24',
      'quit',
      ...VRP_RELAY,
    ]);
    await typeCommands(built, 'R1', [
      'system-view',
      'interface GE0/0/0',
      'ip address 198.51.100.2 24',
      'quit',
      'dhcp enable',
      'ip pool CLIENTS',
      'network 192.0.2.0 mask 255.255.255.0',
      'quit',
      ...VRP_ROUTE,
    ]);
    const lease = (await typeCommands(built, 'PC1', ['dhclient'])).join('\n');
    expect(lease).toContain('DHCP ACK:');
    expect(device(built, 'PC1').ports[0].config.ipAddress).not.toBe('192.0.2.1');
    expect(device(built, 'PC1').ports[0].config.ipAddress).not.toBe('192.0.2.2');
    expect(device(built, 'PC1').ports[0].config.ipAddress).toMatch(/^192\.0\.2\./);
  });

  it('gives no address when the two ends of a trunk use different native VLANs', async () => {
    const sw1 = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 });
    const sw2 = deviceFactory('Huawei-S5700-28TP', { x: 1, y: 0 });
    const router = deviceFactory('Huawei-AR617', { x: 2, y: 0 });
    const pc = deviceFactory('PC', { x: 0, y: 1 });
    sw1.hostname = 'SW1';
    sw2.hostname = 'SW2';
    router.hostname = 'R1';
    pc.hostname = 'PC1';
    const cables = [
      cable(pc, 'eth0', sw1, 'GE0/0/1'),
      cable(sw1, 'GE0/0/24', sw2, 'GE0/0/24'),
      cable(router, 'GE0/0/0', sw2, 'GE0/0/2'),
    ];
    const built = { devices: [sw1, sw2, router, pc], cables };
    markUp(built.devices, cables);
    await typeCommands(built, 'SW1', [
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
      'port trunk pvid vlan 10',
      'return',
    ]);
    await typeCommands(built, 'SW2', [
      'system-view',
      'vlan batch 10 20',
      'interface GE0/0/24',
      'port link-type trunk',
      'port trunk allow-pass vlan 10',
      'port trunk pvid vlan 20',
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
      'dhcp enable',
      'interface vlanif10',
      'dhcp select relay',
      'dhcp relay server-ip 198.51.100.2',
      'return',
    ]);
    await typeCommands(built, 'R1', [
      'system-view',
      'interface GE0/0/0',
      'ip address 198.51.100.2 24',
      'quit',
      'dhcp enable',
      'ip pool CLIENTS',
      'network 192.0.2.0 mask 255.255.255.0',
      'gateway-list 192.0.2.1',
      'quit',
      'ip route-static 192.0.2.0 24 198.51.100.1',
      'return',
    ]);
    const lease = (await typeCommands(built, 'PC1', ['dhclient'])).join('\n');
    expect(lease).toContain('No DHCP server.');
    expect(device(built, 'PC1').ports[0].config.ipAddress).toBeUndefined();
  });

  it('gives no address on a router-on-a-stick trunk whose native VLAN is the client VLAN', async () => {
    const sw = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 });
    const relay = deviceFactory('Huawei-AR617', { x: 1, y: 0 });
    const server = deviceFactory('Huawei-AR617', { x: 2, y: 0 });
    const pc = deviceFactory('PC', { x: 0, y: 1 });
    sw.hostname = 'SW1';
    relay.hostname = 'R1';
    server.hostname = 'R2';
    pc.hostname = 'PC1';
    const cables = [
      cable(pc, 'eth0', sw, 'GE0/0/1'),
      cable(sw, 'GE0/0/24', relay, 'GE0/0/0'),
      cable(server, 'GE0/0/0', sw, 'GE0/0/2'),
    ];
    const built = { devices: [sw, relay, server, pc], cables };
    markUp(built.devices, cables);
    await typeCommands(built, 'SW1', [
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
      'interface GE0/0/24',
      'port link-type trunk',
      'port trunk allow-pass vlan 10 20',
      'port trunk pvid vlan 10',
      'return',
    ]);
    await typeCommands(built, 'R1', [
      'system-view',
      'interface GE0/0/0.10',
      'dot1q termination vid 10',
      'ip address 192.0.2.1 24',
      'quit',
      'interface GE0/0/0.20',
      'dot1q termination vid 20',
      'ip address 198.51.100.1 24',
      'quit',
      'dhcp enable',
      'interface GE0/0/0.10',
      'dhcp select relay',
      'dhcp relay server-ip 198.51.100.2',
      'return',
    ]);
    await typeCommands(built, 'R2', [
      'system-view',
      'interface GE0/0/0',
      'ip address 198.51.100.2 24',
      'quit',
      'dhcp enable',
      'ip pool CLIENTS',
      'network 192.0.2.0 mask 255.255.255.0',
      'gateway-list 192.0.2.1',
      'quit',
      'ip route-static 192.0.2.0 24 198.51.100.1',
      'return',
    ]);
    const lease = (await typeCommands(built, 'PC1', ['dhclient'])).join('\n');
    expect(lease).toContain('No DHCP server.');
    expect(device(built, 'PC1').ports[0].config.ipAddress).toBeUndefined();
  });

  it('gives no address when an untagged access link faces only a router subinterface', async () => {
    const sw = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 });
    const relay = deviceFactory('Huawei-AR617', { x: 1, y: 0 });
    const server = deviceFactory('Huawei-AR617', { x: 2, y: 0 });
    const pc = deviceFactory('PC', { x: 0, y: 1 });
    sw.hostname = 'SW1';
    relay.hostname = 'R1';
    server.hostname = 'R2';
    pc.hostname = 'PC1';
    const cables = [
      cable(pc, 'eth0', sw, 'GE0/0/1'),
      cable(relay, 'GE0/0/0', sw, 'GE0/0/24'),
      cable(server, 'GE0/0/0', sw, 'GE0/0/2'),
    ];
    const built = { devices: [sw, relay, server, pc], cables };
    markUp(built.devices, cables);
    await typeCommands(built, 'SW1', [
      'system-view',
      'vlan batch 10 20',
      'interface GE0/0/1',
      'port link-type access',
      'port default vlan 10',
      'quit',
      'interface GE0/0/24',
      'port link-type access',
      'port default vlan 10',
      'quit',
      'interface GE0/0/2',
      'port link-type access',
      'port default vlan 20',
      'return',
    ]);
    await typeCommands(built, 'R1', [
      'system-view',
      'interface GE0/0/0.10',
      'dot1q termination vid 10',
      'ip address 192.0.2.1 24',
      'quit',
      'interface GE0/0/1',
      'ip address 198.51.100.1 24',
      'quit',
      'dhcp enable',
      'interface GE0/0/0.10',
      'dhcp select relay',
      'dhcp relay server-ip 198.51.100.2',
      'return',
    ]);
    await typeCommands(built, 'R2', [
      'system-view',
      'interface GE0/0/0',
      'ip address 198.51.100.2 24',
      'quit',
      'dhcp enable',
      'ip pool CLIENTS',
      'network 192.0.2.0 mask 255.255.255.0',
      'gateway-list 192.0.2.1',
      'quit',
      'ip route-static 192.0.2.0 24 198.51.100.1',
      'return',
    ]);
    const lease = (await typeCommands(built, 'PC1', ['dhclient'])).join('\n');
    expect(lease).toContain('No DHCP server.');
    expect(device(built, 'PC1').ports[0].config.ipAddress).toBeUndefined();
  });

  it('clears the relay server from the running configuration when relay is undone', async () => {
    const built = vrpPair();
    await typeCommands(built, 'SW1', [
      'system-view',
      'vlan batch 10',
      'dhcp enable',
      'interface vlanif10',
      'dhcp select relay',
      'dhcp relay server-ip 198.51.100.2',
      'undo dhcp select relay',
      'return',
    ]);
    const vlanif = device(built, 'SW1').vlanifs?.find((item) => item.vlanId === 10);
    expect(vlanif?.dhcpSelect).toBeUndefined();
    expect(vlanif?.relayServers ?? []).toEqual([]);
    const shown = (await typeCommands(built, 'SW1', ['display current-configuration'])).join('\n');
    expect(shown).not.toContain('dhcp relay server-ip');
    expect(shown).not.toContain('dhcp select relay');
  });
});
