import { describe, expect, it } from 'vitest';
import { createNetworkStore } from '../store/useNetworkStore';
import { networkOf } from '../utils/ipv4';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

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

describe('1b. Huawei ACLs keep their behaviour (no implicit deny)', () => {
  it('lets a packet through when no rule of a traffic-filter ACL matches', async () => {
    const net = network();
    const a = net.add('PC');
    const b = net.add('PC');
    const sw = net.add('Huawei-S5700-28TP');
    net.cable('a-sw', a, 'eth0', sw, 'GE0/0/1');
    net.cable('b-sw', b, 'eth0', sw, 'GE0/0/2');
    await net.type(a, 'ip 192.0.2.10/24');
    await net.type(b, 'ip 192.0.2.20/24');
    await net.type(sw, 'system-view', 'acl rule add block-telnet deny GE0/0/1 in protocol=tcp dstport=23');
    expect(await net.type(a, 'ping 192.0.2.20')).toContain(' 0.00% packet loss');
  });
});

describe('4b. Huawei undo vlan and VLAN descriptions', () => {
  it('undo vlan deletes the VLAN and sends its ports back to VLAN 1', async () => {
    const net = network();
    const sw = net.add('Huawei-S5700-28TP');
    await net.type(sw, 'system-view', 'vlan batch 20', 'interface GE0/0/1', 'port link-type access', 'port default vlan 20', 'quit');
    await net.type(sw, 'undo vlan 20');
    const after = net.device(sw);
    expect(after.vlans).not.toContain(20);
    expect(after.ports.find((p) => p.name === 'GE0/0/1')!.config.vlan).toBe(1);
  });

  it('undo vlan 1 is refused', async () => {
    const net = network();
    const sw = net.add('Huawei-S5700-28TP');
    const out = await net.type(sw, 'system-view', 'undo vlan 1');
    expect(out).toMatch(/Error: VLAN 1 cannot be deleted/);
  });

  it('a description typed in VLAN view is stored and shown by display vlan', async () => {
    const net = network();
    const sw = net.add('Huawei-S5700-28TP');
    await net.type(sw, 'system-view', 'vlan 30', 'description Sales floor', 'quit');
    expect(net.device(sw).vlanNames).toEqual([{ id: 30, name: 'Sales floor' }]);
    const out = await net.type(sw, 'display vlan');
    expect(out).toContain('Description of VLAN 30: Sales floor');
  });
});

describe('3. Standard access lists', () => {
  it('says clearly that an access group needs an extended list, and changes nothing', async () => {
    const net = network();
    const r = net.add('Cisco-ISR-4321');
    const out = await net.type(r, 'enable', 'configure terminal', 'access-list 10 permit any', 'interface GE0/0/0', 'ip access-group 10 in');
    expect(out).toContain('standard access lists (1-99) cannot be applied to an interface');
    expect(net.device(r).aclRules ?? []).toHaveLength(0);
  });
});

describe('6. Cisco commands print nothing when accepted', () => {
  it('vlan <id> and router ospf print nothing on a Cisco switch and router', async () => {
    const net = network();
    const sw = net.add('Cisco-Catalyst-2960L');
    // The last log line is the echo of the command itself: nothing may follow it.
    const out = await net.type(sw, 'enable', 'configure terminal', 'vlan 20');
    expect(out.split('\n').slice(-1)[0]).toMatch(/vlan 20$/);
    const r = net.add('Cisco-ISR-4321');
    const out2 = await net.type(r, 'enable', 'configure terminal', 'router ospf 1');
    expect(out2.split('\n').slice(-1)[0]).toMatch(/router ospf 1$/);
  });
});

describe('2b. Saved topologies with the old route values', () => {
  it('a connected route saved with the host address still shows the network in route print on a PC', async () => {
    const net = network();
    const pc = net.add('PC');
    await net.type(pc, 'ip 192.0.2.10/24');
    const stored = net.device(pc);
    stored.routingTable = (stored.routingTable ?? []).map((route) =>
      route.proto === 'Direct' ? { ...route, destination: '192.0.2.10' } : route,
    );
    const out = await net.type(pc, 'route print');
    expect(out).toContain('192.0.2.0');
    expect(out).not.toContain('192.0.2.10 ');
    expect(networkOf('192.0.2.10', 24)).toBe('192.0.2.0');
  });
});
