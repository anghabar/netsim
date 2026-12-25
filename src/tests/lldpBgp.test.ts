import { describe, expect, it } from 'vitest';
import { deviceFactory } from '../store/slices/createTopologySlice';
import type { NetworkCable, NetworkDevice } from '../types/NetworkTypes';
import { typeCommands } from './features/guided-labs/fixtures';

function link(a: NetworkDevice, aPort: string, b: NetworkDevice, bPort: string, id: string): NetworkCable {
  const left = a.ports.find((port) => port.name === aPort);
  const right = b.ports.find((port) => port.name === bPort);
  if (!left || !right) throw new Error(`missing port ${aPort} or ${bPort}`);
  const cable: NetworkCable = {
    id,
    type: 'copper',
    sourceDeviceId: a.id,
    sourcePortId: left.id,
    targetDeviceId: b.id,
    targetPortId: right.id,
  };
  left.status = 'up';
  left.connectedCableId = cable.id;
  right.status = 'up';
  right.connectedCableId = cable.id;
  return cable;
}

describe('LLDP neighbours', () => {
  it('lists the device at the other end of a link that is up', async () => {
    const sw1 = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 });
    const sw2 = deviceFactory('Huawei-S5700-28TP', { x: 1, y: 0 });
    sw1.hostname = 'SW1';
    sw2.hostname = 'SW2';
    sw2.macAddress = '50:50:00:00:00:22';
    const built = { devices: [sw1, sw2], cables: [link(sw1, 'GE0/0/1', sw2, 'GE0/0/2', 'c1')] };

    const out = (await typeCommands(built, 'SW1', ['display lldp neighbor brief'])).join('\n');
    expect(out).toContain('SW2');
    expect(out).toContain('GE0/0/1');
    expect(out).toContain('GE0/0/2');
    expect(out).toContain('50:50:00:00:00:22');
    expect(out).not.toContain('No LLDP neighbors.');
  });

  it('shows no neighbour when the local port is shut', async () => {
    const sw1 = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 });
    const sw2 = deviceFactory('Huawei-S5700-28TP', { x: 1, y: 0 });
    sw1.hostname = 'SW1';
    sw2.hostname = 'SW2';
    const built = { devices: [sw1, sw2], cables: [link(sw1, 'GE0/0/1', sw2, 'GE0/0/2', 'c1')] };

    await typeCommands(built, 'SW1', ['system-view', 'interface GE0/0/1', 'shutdown', 'return']);
    const out = (await typeCommands(built, 'SW1', ['display lldp neighbor brief'])).join('\n');
    expect(out).toContain('No LLDP neighbors.');
    expect(out).not.toContain('SW2');
  });
});

describe('BGP sessions', () => {
  async function twoRouters() {
    const r1 = deviceFactory('Huawei-AR617', { x: 0, y: 0 });
    const r2 = deviceFactory('Huawei-AR617', { x: 1, y: 0 });
    r1.hostname = 'R1';
    r2.hostname = 'R2';
    const built = { devices: [r1, r2], cables: [link(r1, 'GE0/0/0', r2, 'GE0/0/0', 'c1')] };
    await typeCommands(built, 'R1', [
      'system-view',
      'interface GE0/0/0',
      'ip address 192.0.2.1 255.255.255.252',
      'quit',
    ]);
    await typeCommands(built, 'R2', [
      'system-view',
      'interface GE0/0/0',
      'ip address 192.0.2.2 255.255.255.252',
      'quit',
    ]);
    return built;
  }

  it('establishes a session when both routers peer with matching AS numbers', async () => {
    const built = await twoRouters();
    await typeCommands(built, 'R1', ['bgp 65001', 'peer 192.0.2.2 as-number 65002', 'return']);
    await typeCommands(built, 'R2', ['bgp 65002', 'peer 192.0.2.1 as-number 65001', 'return']);

    const out = (await typeCommands(built, 'R1', ['display bgp peer'])).join('\n');
    expect(out).toContain('192.0.2.2');
    expect(out).toContain('Established');
    expect(out).toContain('Peers established : 1');
    expect(out).not.toMatch(/MsgRcvd|00:00:00/);
  });

  it('does not establish a session when the remote router does not peer back', async () => {
    const built = await twoRouters();
    await typeCommands(built, 'R1', ['bgp 65001', 'peer 192.0.2.2 as-number 65002', 'return']);
    await typeCommands(built, 'R2', ['bgp 65002', 'return']);

    const out = (await typeCommands(built, 'R1', ['display bgp peer'])).join('\n');
    expect(out).toContain('Active');
    expect(out).not.toContain('Established');
    expect(out).toContain('Peers established : 0');
  });

  it('stays Idle when the remote AS does not match', async () => {
    const built = await twoRouters();
    await typeCommands(built, 'R1', ['bgp 65001', 'peer 192.0.2.2 as-number 65002', 'return']);
    await typeCommands(built, 'R2', ['bgp 65003', 'peer 192.0.2.1 as-number 65001', 'return']);

    const out = (await typeCommands(built, 'R1', ['display bgp peer'])).join('\n');
    expect(out).toContain('Idle');
    expect(out).not.toContain('Established');
  });

  it('stays Connect when the peer cannot be reached, even if the remote router has no BGP', async () => {
    const built = await twoRouters();
    built.cables = [];
    await typeCommands(built, 'R1', ['bgp 65001', 'peer 192.0.2.2 as-number 65002', 'return']);

    const out = (await typeCommands(built, 'R1', ['display bgp peer'])).join('\n');
    expect(out).toContain('Connect');
    expect(out).not.toContain('Active');
    expect(out).not.toContain('Established');
  });

  it('does not establish when the remote router peers with a local address it cannot reach', async () => {
    const built = await twoRouters();
    const r3 = deviceFactory('Huawei-AR617', { x: 2, y: 0 });
    r3.hostname = 'R3';
    const r1 = built.devices.find((device) => device.hostname === 'R1');
    if (!r1) throw new Error('no R1');
    built.devices.push(r3);
    built.cables.push(link(r1, 'GE0/0/1', r3, 'GE0/0/0', 'c2'));
    await typeCommands(built, 'R1', [
      'system-view',
      'interface GE0/0/1',
      'ip address 198.51.100.1 255.255.255.0',
      'quit',
    ]);
    await typeCommands(built, 'R1', ['bgp 65001', 'peer 192.0.2.2 as-number 65002', 'return']);
    await typeCommands(built, 'R2', ['bgp 65002', 'peer 198.51.100.1 as-number 65001', 'return']);

    const out = (await typeCommands(built, 'R1', ['display bgp peer'])).join('\n');
    expect(out).not.toContain('Established');
    expect(out).toContain('Peers established : 0');
  });

  it('does not use a VLAN interface address whose VLAN does not exist', async () => {
    const sw1 = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 });
    const r1 = deviceFactory('Huawei-AR617', { x: 1, y: 0 });
    sw1.hostname = 'SW1';
    r1.hostname = 'R1';
    sw1.vlans = [1];
    sw1.vlanifs = [{ id: 'vlanif10', vlanId: 10, enabled: true, ipAddress: '192.0.2.2', subnetMask: 24 }];
    const built = { devices: [sw1, r1], cables: [link(sw1, 'GE0/0/1', r1, 'GE0/0/0', 'c1')] };
    await typeCommands(built, 'R1', [
      'system-view',
      'interface GE0/0/0',
      'ip address 192.0.2.1 255.255.255.0',
      'quit',
      'bgp 65001',
      'peer 192.0.2.2 as-number 65001',
      'return',
    ]);

    const out = (await typeCommands(built, 'R1', ['display bgp peer'])).join('\n');
    expect(out).toContain('Idle');
    expect(out).not.toContain('Established');
  });
});
