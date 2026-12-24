/**
 * DHCP server and client, end to end through the CLI: a router with a pool, switches, PCs.
 */

import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { executeCliCommand, initializeCommandRegistry } from '../../../store/slices/cli/CommandExecutor';
import type { NetworkCable, NetworkDevice } from '../../../types/NetworkTypes';
import { createMockDevice } from '../testUtils';

const port = (id: string, ip?: string, prefix?: number) => ({
  id,
  name: id,
  type: 'RJ45',
  status: 'up',
  config: { mode: 'access', enabled: true, vlan: 1, ipAddress: ip, subnetMask: prefix },
});

const cable = (id: string, a: string, ap: string, b: string, bp: string): NetworkCable => ({
  id,
  type: 'Copper',
  sourceDeviceId: a,
  sourcePortId: ap,
  targetDeviceId: b,
  targetPortId: bp,
} as NetworkCable);

/** Runs CLI lines on a device and applies the results to the topology, as the store does. */
class Lab {
  devices: NetworkDevice[] = [];
  cables: NetworkCable[] = [];

  get(id: string): NetworkDevice {
    const found = this.devices.find((d) => d.id === id);
    if (!found) throw new Error(`no device ${id}`);
    return found;
  }

  async run(id: string, line: string): Promise<string> {
    const result = await executeCliCommand(
      line,
      this.get(id),
      this.devices,
      this.cables,
      (cloneId) => JSON.parse(JSON.stringify(this.get(cloneId))),
      () => {},
      []
    );
    if (result.device) {
      const updated = result.device;
      this.devices = this.devices.map((d) => (d.id === id ? updated : d));
    }
    result.deviceUpdates?.forEach((updated, otherId) => {
      this.devices = this.devices.map((d) => (d.id === otherId ? updated : d));
    });
    return result.output.join('\n');
  }

  async script(id: string, lines: string[]): Promise<void> {
    for (const line of lines) await this.run(id, line);
  }
}

const buildLab = (): Lab => {
  const lab = new Lab();
  const router = createMockDevice({
    id: 'R1', hostname: 'R1', vendor: 'Huawei', model: 'Huawei-AR617', type: 'Router',
    ports: [port('GE0/0/0', '192.168.10.1', 24), port('GE0/0/1', '192.168.30.1', 30)],
  });
  const sw1 = createMockDevice({
    id: 'SW1', hostname: 'SW1', vendor: 'Huawei', model: 'Huawei-S5700-28TP', type: 'Switch',
    ports: [port('p1'), port('p2'), port('p3')],
  });
  const sw2 = createMockDevice({
    id: 'SW2', hostname: 'SW2', vendor: 'Huawei', model: 'Huawei-S5700-28TP', type: 'Switch',
    ports: [port('p1'), port('p2'), port('p3')],
  });
  const sw3 = createMockDevice({
    id: 'SW3', hostname: 'SW3', vendor: 'Huawei', model: 'Huawei-S5700-28TP', type: 'Switch',
    ports: [port('p1')],
  });
  const pc = (id: string) => createMockDevice({
    id, hostname: id, vendor: 'PC', model: 'PC', type: 'PC', ports: [port('eth0')],
  });
  lab.devices = [router, sw1, sw2, sw3, pc('PC1'), pc('PC2'), pc('PC3'), pc('PC4'), pc('PC5')];
  lab.cables = [
    cable('c1', 'R1', 'GE0/0/0', 'SW1', 'p1'),
    cable('c2', 'PC1', 'eth0', 'SW1', 'p2'),
    cable('c3', 'PC2', 'eth0', 'SW1', 'p3'),
    cable('c4', 'R1', 'GE0/0/1', 'SW2', 'p1'),
    cable('c5', 'PC3', 'eth0', 'SW2', 'p2'),
    cable('c6', 'PC4', 'eth0', 'SW2', 'p3'),
    cable('c7', 'PC5', 'eth0', 'SW3', 'p1'),
  ];
  return lab;
};

const LAN1_POOL = [
  'system-view',
  'dhcp enable',
  'ip pool LAN1',
  'gateway-list 192.168.10.1',
  'network 192.168.10.0 mask 255.255.255.0',
  'dns-list 8.8.8.8',
  'quit',
];

describe('DHCP server and client through the CLI', () => {
  beforeAll(() => {
    initializeCommandRegistry();
  });

  let lab: Lab;
  beforeEach(() => {
    lab = buildLab();
  });

  it('gives no address before a server is configured', async () => {
    const out = await lab.run('PC1', 'dhclient');
    expect(out).toContain('No DHCP server.');
    expect(lab.get('PC1').ports[0].config.ipAddress).toBeUndefined();
  });

  it('needs system-view for dhcp enable', async () => {
    const out = await lab.run('R1', 'dhcp enable');
    expect(out).toMatch(/system-view/);
    expect(lab.get('R1').dhcpEnabled).toBeFalsy();
  });

  it('hands out different addresses with mask, gateway and DNS', async () => {
    await lab.script('R1', LAN1_POOL);
    const first = await lab.run('PC1', 'dhclient');
    const second = await lab.run('PC2', 'dhclient');

    expect(first).toContain('DHCP ACK: 192.168.10.2/24');
    expect(first).toContain('gw 192.168.10.1');
    expect(first).toContain('DNS: 8.8.8.8');
    expect(second).toContain('DHCP ACK: 192.168.10.3/24');

    const pc1 = lab.get('PC1');
    expect(pc1.ports[0].config.ipAddress).toBe('192.168.10.2');
    expect(pc1.ports[0].config.subnetMask).toBe(24);
    expect(pc1.defaultGateway).toBe('192.168.10.1');
    expect(pc1.dnsServers).toEqual(['8.8.8.8']);
    expect(lab.get('PC2').ports[0].config.ipAddress).toBe('192.168.10.3');
  });

  it('never gives an excluded address', async () => {
    await lab.script('R1', [...LAN1_POOL.slice(0, -1), 'excluded-ip-address 192.168.10.1 192.168.10.10', 'quit']);
    const out = await lab.run('PC1', 'dhclient');
    expect(out).toContain('DHCP ACK: 192.168.10.11/24');
  });

  it('keeps the same lease when the client asks again', async () => {
    await lab.script('R1', LAN1_POOL);
    await lab.run('PC1', 'dhclient');
    const again = await lab.run('PC1', 'dhclient');
    expect(again).toContain('DHCP ACK: 192.168.10.2/24');
    expect(lab.get('R1').dhcpPools?.[0].usedIps).toEqual(['192.168.10.2']);
  });

  it('answers clearly when the pool is exhausted', async () => {
    // A /30 has one usable host besides the gateway
    await lab.script('R1', [
      'system-view', 'dhcp enable', 'ip pool TINY', 'gateway-list 192.168.30.1',
      'network 192.168.30.0 mask 255.255.255.252', 'quit',
    ]);
    expect(await lab.run('PC3', 'dhclient')).toContain('DHCP ACK: 192.168.30.2/30');
    expect(await lab.run('PC4', 'dhclient')).toContain('DHCP pool exhausted.');
  });

  it('does not reach a client on a segment the server is not connected to', async () => {
    await lab.script('R1', LAN1_POOL);
    expect(await lab.run('PC5', 'dhclient')).toContain('No DHCP server.');
  });

  it('pings work with the leased addresses', async () => {
    await lab.script('R1', LAN1_POOL);
    await lab.run('PC1', 'dhclient');
    await lab.run('PC2', 'dhclient');
    expect(await lab.run('PC1', 'ping 192.168.10.3')).toContain('Reply from 192.168.10.3');
    expect(await lab.run('PC1', 'ping 192.168.10.1')).toContain('Reply from 192.168.10.1');
  });

  it('shows the pool and the leases on the server', async () => {
    await lab.script('R1', [...LAN1_POOL.slice(0, -1), 'excluded-ip-address 192.168.10.1 192.168.10.10', 'quit']);
    await lab.run('PC1', 'dhclient');
    const pools = await lab.run('R1', 'display ip pool');
    expect(pools).toContain('LAN1');
    expect(pools).toContain('192.168.10.0/24');
    const bindings = await lab.run('R1', 'display ip pool interface');
    expect(bindings).toContain('192.168.10.11');
  });

  it('shows the DHCP configuration in the running configuration', async () => {
    await lab.script('R1', [...LAN1_POOL.slice(0, -1), 'excluded-ip-address 192.168.10.1 192.168.10.10', 'quit']);
    const config = await lab.run('R1', 'display current-configuration');
    expect(config).toContain('ip pool LAN1');
    expect(config).toContain('gateway-list 192.168.10.1');
    expect(config).toContain('network 192.168.10.0 mask 255.255.255.0');
    expect(config).toContain('dns-list 8.8.8.8');
    expect(config).toContain('excluded-ip-address 192.168.10.1 192.168.10.10');
  });

  it('keeps the pools when the topology is saved and loaded', async () => {
    await lab.script('R1', LAN1_POOL);
    await lab.run('PC1', 'dhclient');
    const before = await lab.run('R1', 'display ip pool interface');
    lab.devices = JSON.parse(JSON.stringify(lab.devices));
    expect(await lab.run('R1', 'display ip pool interface')).toBe(before);
    expect(lab.get('PC1').ports[0].config.ipAddress).toBe('192.168.10.2');
  });

  it('keeps a saved device without DHCP settings working', async () => {
    const out = await lab.run('SW1', 'display ip pool');
    expect(out).toContain('not enabled');
  });
});
