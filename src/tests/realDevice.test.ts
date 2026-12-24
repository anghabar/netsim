import { describe, expect, it } from 'vitest';
import { createNetworkStore } from '../store/useNetworkStore';
import { getNetworkAddress } from '../utils/networkUtils';
import { networkOf } from '../utils/ipv4';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A small network driven through the store, the same way the console drives it. */
const network = () => {
  const store = createNetworkStore();
  const add = (model: string): string => (store.getState() as any).addDevice(model).id;
  const device = (id: string) => store.getState().devices.find((d) => d.id === id)!;
  const portId = (id: string, name: string) => device(id).ports.find((p) => p.name === name)!.id;
  const type = async (id: string, ...commands: string[]): Promise<string> => {
    store.getState().openConsole(id);
    const before = device(id).consoleLogs.length;
    for (const command of commands) {
      store.getState().executeCommand(command);
      await settle();
    }
    return device(id).consoleLogs.slice(before).join('\n');
  };
  const cable = (id: string, from: string, fromPort: string, to: string, toPort: string) =>
    store.getState().addCable({
      id,
      sourceDeviceId: from,
      sourcePortId: portId(from, fromPort),
      targetDeviceId: to,
      targetPortId: portId(to, toPort),
      type: 'copper',
    } as any);
  return { store, add, device, type, cable };
};

/** PC A (192.0.2.10) and PC B (198.51.100.20) on either side of a Cisco router. */
const routed = async () => {
  const net = network();
  const a = net.add('PC');
  const b = net.add('PC');
  const r = net.add('Cisco-ISR-4321');
  net.cable('a-r', a, 'eth0', r, 'GE0/0/0');
  net.cable('b-r', b, 'eth0', r, 'GE0/0/1');
  await net.type(a, 'ip 192.0.2.10/24 192.0.2.1');
  await net.type(b, 'ip 198.51.100.20/24 198.51.100.1');
  await net.type(
    r,
    'enable',
    'configure terminal',
    'interface GigabitEthernet0/0/0',
    'ip address 192.0.2.1 255.255.255.0',
    'no shutdown',
    'exit',
    'interface GigabitEthernet0/0/1',
    'ip address 198.51.100.1 255.255.255.0',
    'no shutdown',
    'end',
  );
  return { ...net, a, b, r };
};

describe('0. Baseline: the routed network works without access lists', () => {
  it('pings across the router', async () => {
    const { type, a, r } = await routed();
    expect(await type(a, 'ping 198.51.100.20')).toContain(' 0.00% packet loss');
    expect(r).toBeTruthy();
  });
});

describe('1. Cisco access lists have an implicit deny', () => {
  it('drops a packet that matches no line of a list applied to a port', async () => {
    const { type, a, r } = await routed();
    await type(
      r,
      'configure terminal',
      'access-list 110 deny tcp host 192.0.2.10 any eq 23',
      'interface GigabitEthernet0/0/0',
      'ip access-group 110 in',
      'end',
    );
    expect(await type(a, 'ping 198.51.100.20')).toContain('100.00% packet loss');
  });

  it('lets a packet through once a line permits it', async () => {
    const { type, a, r } = await routed();
    await type(
      r,
      'configure terminal',
      'access-list 110 deny tcp host 192.0.2.10 any eq 23',
      'access-list 110 permit ip any any',
      'interface GigabitEthernet0/0/0',
      'ip access-group 110 in',
      'end',
    );
    expect(await type(a, 'ping 198.51.100.20')).toContain(' 0.00% packet loss');
  });

  it('prints nothing when the access group is applied (no note about the implicit deny)', async () => {
    const { type, r } = await routed();
    const out = await type(
      r,
      'configure terminal',
      'access-list 110 permit ip any any',
      'interface GigabitEthernet0/0/0',
      'ip access-group 110 in',
      'end',
    );
    expect(out).not.toMatch(/implicit|Note:/);
  });

  it('filters nothing when the access group names a list that does not exist', async () => {
    const { type, a, r } = await routed();
    await type(r, 'configure terminal', 'interface GigabitEthernet0/0/0', 'ip access-group 120 in', 'end');
    expect(await type(a, 'ping 198.51.100.20')).toContain(' 0.00% packet loss');
  });
});

describe('2. Network addresses', () => {
  it('returns the network for every prefix from 0 to 32', () => {
    for (const ip of ['192.168.1.100', '10.50.100.200', '172.16.50.100', '8.8.8.8', '203.0.113.255']) {
      for (let prefix = 0; prefix <= 32; prefix += 1) {
        expect(getNetworkAddress(ip, prefix)).toBe(networkOf(ip, prefix));
      }
    }
    expect(getNetworkAddress('192.168.1.100', 24)).toBe('192.168.1.0');
    expect(getNetworkAddress('192.168.1.200', 25)).toBe('192.168.1.128');
    expect(getNetworkAddress('8.8.8.8', 0)).toBe('0.0.0.0');
  });

  it('shows the network for a connected route saved with the old value (the host address)', async () => {
    const { store, type, r } = await routed();
    const stored = store.getState().devices.find((d) => d.id === r)!;
    stored.routingTable = (stored.routingTable ?? []).map((route) =>
      route.proto === 'Direct' ? { ...route, destination: '192.0.2.1' } : route,
    );
    const out = await type(r, 'show ip route');
    expect(out).toContain('192.0.2.0/24');
    expect(out).not.toContain('192.0.2.1/24');
  });
});

describe('4. Small commands that beginners type', () => {
  it('arp -a is accepted on a PC', async () => {
    const { type, a } = await routed();
    expect(await type(a, 'arp -a')).not.toMatch(/Unrecognized|Unknown command|not recognized/i);
  });

  it('no vlan <id> on Cisco removes the VLAN', async () => {
    const net = network();
    const sw = net.add('Cisco-Catalyst-2960L');
    await net.type(sw, 'enable', 'configure terminal', 'vlan 20', 'exit');
    const out = await net.type(sw, 'no vlan 20', 'end', 'show vlan brief');
    expect(out).not.toMatch(/Unrecognized|Invalid input/);
    expect(net.device(sw).vlans).not.toContain(20);
  });

  it('stores the name of a Cisco VLAN and shows it in show vlan brief', async () => {
    const net = network();
    const sw = net.add('Cisco-Catalyst-2960L');
    await net.type(sw, 'enable', 'configure terminal', 'vlan 20', 'name Sales', 'end');
    const out = await net.type(sw, 'show vlan brief');
    expect(out).toContain('Sales');
    expect(out).not.toContain('does not store');
  });
});

describe('5. Ping on the same subnet with no answer', () => {
  it('does not say "No route to host" when the other PC is missing on the same subnet', async () => {
    const net = network();
    const a = net.add('PC');
    await net.type(a, 'ip 192.0.2.10/24');
    await net.type(net.add('PC'), 'ip 192.0.2.20/24');
    const out = await net.type(a, 'ping 192.0.2.20');
    expect(out).not.toContain('No route to host');
    expect(out).toContain('Destination host unreachable');
  });
});

describe('7. Messages in English', () => {
  it('prints English text for batch VLAN creation on Huawei', async () => {
    const net = network();
    const sw = net.add('Huawei-S5700-28TP');
    const out = await net.type(sw, 'system-view', 'vlan batch 10 20');
    expect(out).not.toMatch(/creadas|simulado|no existe|interfaz|dispositivo|correctamente|error al/i);
  });
});
