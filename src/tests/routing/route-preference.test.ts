import { describe, expect, it } from 'vitest';
import { IpRouteStaticCommand } from '../../store/slices/cli/commands/system/IpRouteStaticCommand';
import { IosIpRouteCommand } from '../../store/slices/cli/commands/system/IosIpRouteCommand';
import { DisplayIpRoutingTableCommand } from '../../store/slices/cli/commands/display/DisplayIpRoutingTableCommand';
import { createMockContext, createMockDevice } from '../commands/testUtils';
import type { NetworkCable, NetworkDevice, NetworkPort, RouteEntry } from '../../types/NetworkTypes';

const port = (id: string, name: string, ip: string): NetworkPort => ({
  id,
  name,
  type: 'RJ45',
  status: 'up',
  config: { mode: 'access', enabled: true, vlan: 1, ipAddress: ip, subnetMask: 24 },
} as NetworkPort);

const cable = (id: string, a: NetworkDevice, pa: string, b: NetworkDevice, pb: string): NetworkCable =>
  ({ id, type: 'copper', sourceDeviceId: a.id, sourcePortId: pa, targetDeviceId: b.id, targetPortId: pb } as NetworkCable);

const staticRoute = (nextHop: string, pre: number): RouteEntry => ({
  destination: '192.0.2.0',
  mask: 24,
  proto: 'Static',
  pre,
  cost: 0,
  nextHop,
  interface: '',
});

/** R1 with two uplinks (10.0.0.1 and 10.0.1.1) to R2 and R3, and two static routes to 192.0.2.0/24. */
const twoUplinks = () => {
  const r1 = createMockDevice({
    id: 'r1',
    hostname: 'R1',
    ports: [port('p1', 'GE0/0/0', '10.0.0.1'), port('p2', 'GE0/0/1', '10.0.1.1')],
  });
  const r2 = createMockDevice({ id: 'r2', hostname: 'R2', ports: [port('q1', 'GE0/0/0', '10.0.0.2')] });
  const r3 = createMockDevice({ id: 'r3', hostname: 'R3', ports: [port('s1', 'GE0/0/0', '10.0.1.2')] });
  const cables = [cable('c1', r1, 'p1', r2, 'q1'), cable('c2', r1, 'p2', r3, 's1')];
  return { r1, r2, r3, cables, devices: [r1, r2, r3] };
};

const display = (device: NetworkDevice, devices: NetworkDevice[], cables: NetworkCable[]): string[] => {
  const cmd = new DisplayIpRoutingTableCommand();
  return cmd.execute(createMockContext(device, 'display ip routing-table', devices, cables)).output;
};

describe('ip route-static preference (Huawei VRP)', () => {
  it('keeps the preference that was typed', () => {
    const device = createMockDevice();
    device.cliState.view = 'system-view';
    const ctx = createMockContext(device, 'ip route-static 192.0.2.0 24 10.0.0.2 preference 120');
    expect(new IpRouteStaticCommand().validate(ctx).valid).toBe(true);
    new IpRouteStaticCommand().execute(ctx);
    expect(device.routingTable?.[0]).toMatchObject({ destination: '192.0.2.0', mask: 24, nextHop: '10.0.0.2', pre: 120 });
  });

  it('keeps the default preference 60 when none is typed', () => {
    const device = createMockDevice();
    device.cliState.view = 'system-view';
    new IpRouteStaticCommand().execute(createMockContext(device, 'ip route-static 192.0.2.0 24 10.0.0.2'));
    expect(device.routingTable?.[0].pre).toBe(60);
  });

  it('rejects a preference outside 1 to 255', () => {
    const device = createMockDevice();
    device.cliState.view = 'system-view';
    const ctx = createMockContext(device, 'ip route-static 192.0.2.0 24 10.0.0.2 preference 300');
    expect(new IpRouteStaticCommand().validate(ctx).valid).toBe(false);
  });

  it('shows the true preference in the routing table', () => {
    const { r1, cables, devices } = twoUplinks();
    r1.routingTable = [staticRoute('10.0.0.2', 120), staticRoute('10.0.1.2', 60)];
    const rows = display(r1, devices, cables).filter((l) => l.startsWith('192.0.2.0/24'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('10.0.1.2');
    expect(rows[0]).toMatch(/Static\s+60\b/);
  });

  it('shows the route with the higher preference when it is the only one usable', () => {
    const { r1, cables, devices } = twoUplinks();
    r1.routingTable = [staticRoute('10.0.0.2', 60), staticRoute('10.0.1.2', 120)];
    r1.ports[0].status = 'down';
    const rows = display(r1, devices, cables).filter((l) => l.startsWith('192.0.2.0/24'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('10.0.1.2');
    expect(rows[0]).toMatch(/Static\s+120\b/);
  });

  it('keeps the first written route when two equal routes are usable', () => {
    const { r1, cables, devices } = twoUplinks();
    r1.routingTable = [staticRoute('10.0.0.2', 60), staticRoute('10.0.1.2', 60)];
    const rows = display(r1, devices, cables).filter((l) => l.startsWith('192.0.2.0/24'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('10.0.0.2');
  });
});

describe('ip route <net> <mask> <next-hop> <distance> (IOS form)', () => {
  it('stores the distance given at the end of the command', () => {
    const device = createMockDevice({ vendor: 'Cisco' });
    device.cliState.view = 'system-view';
    const ctx = createMockContext(device, 'ip route 192.0.2.0 255.255.255.0 10.0.0.2 200', [device], [], 'cisco');
    const cmd = new IosIpRouteCommand();
    expect(cmd.canHandle(ctx)).toBe(true);
    expect(cmd.validate(ctx).valid).toBe(true);
    cmd.execute(ctx);
    expect(device.routingTable?.[0]).toMatchObject({
      destination: '192.0.2.0',
      mask: 24,
      proto: 'Static',
      nextHop: '10.0.0.2',
      pre: 200,
    });
  });

  it('uses distance 1 when none is given', () => {
    const device = createMockDevice({ vendor: 'Cisco' });
    device.cliState.view = 'system-view';
    const ctx = createMockContext(device, 'ip route 192.0.2.0 255.255.255.0 10.0.0.2', [device], [], 'cisco');
    new IosIpRouteCommand().execute(ctx);
    expect(device.routingTable?.[0].pre).toBe(1);
  });
});
