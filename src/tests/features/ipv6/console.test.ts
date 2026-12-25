import { describe, expect, it } from 'vitest';
import { parseTopology } from '../../../utils/topology/topologyGuards';
import { formatCiscoRunningConfig } from '../../../store/slices/cli/formatters';
import { buildLab, readLab, solve, typeCommands } from '../guided-labs/fixtures';
import { ping6, forward } from '../../../features/ipv6/domain/forwarding';
import { buildNetworkView } from '../../../features/guided-labs/domain/network';
import { parseIpv6 } from '../../../features/ipv6/domain/address';
import { hasIpv6Route, ipv6Of, ipv6PortOf } from '../../../features/ipv6/domain/model';
import type { NetworkDevice, NetworkPort } from '../../../types/NetworkTypes';

const portV6 = (d: NetworkDevice, name: string) => ipv6PortOf(d.ports.find((p) => p.name === name) as NetworkPort);

const lab = readLab('ipv6-static-route');
const dev = (built: ReturnType<typeof buildLab>, name: string): NetworkDevice => {
  const d = built.devices.find((x) => x.hostname === name);
  if (!d) throw new Error(`no ${name}`);
  return d;
};
const addrs = (text: string) => {
  const r = parseIpv6(text);
  if (!r.ok) throw new Error(text);
  return r.value;
};

describe('IPv6 console commands on a router', () => {
  it('sets an address on the selected interface and shows it', async () => {
    const built = buildLab(lab);
    const out = await typeCommands(built, 'R1', [
      'configure terminal',
      'interface GE0/0/1',
      'ipv6 address 2001:DB8:1::1/64',
      'exit',
      'show ipv6 interface brief',
    ]);
    expect(out.join('\n')).toContain('2001:db8:1::1/64');
    expect(out.join('\n')).toContain('GE0/0/1');
  });

  it('refuses a wrong address with an IOS-style message and stores nothing', async () => {
    const built = buildLab(lab);
    const out = await typeCommands(built, 'R1', [
      'configure terminal',
      'interface GE0/0/1',
      'ipv6 address 2001:db8:1::zz/64',
      'ipv6 address 2001:db8:1::1/200',
      'ipv6 address ff02::1/64',
      'ipv6 address 2001:db8:1::1',
    ]);
    const errors = out.filter((line) => line.startsWith('%'));
    expect(errors.length).toBe(4);
    expect(dev(built, 'R1').ports.find((p) => p.name === 'GE0/0/1')?.config).not.toHaveProperty('ipv6Addresses');
  });

  it('refuses an interface address command outside interface view', async () => {
    const built = buildLab(lab);
    const out = await typeCommands(built, 'R1', ['configure terminal', 'ipv6 address 2001:db8:1::1/64']);
    expect(out.join('\n')).toContain('Type interface <name> first.');
  });

  it('builds an EUI-64 address from the interface MAC and removes an address with no', async () => {
    const built = buildLab(lab);
    const r1 = dev(built, 'R1');
    const out = await typeCommands(built, 'R1', [
      'configure terminal',
      'interface GE0/0/1',
      'ipv6 address 2001:db8:1::/64 eui-64',
      'show ipv6 interface brief',
      'no ipv6 address 2001:db8:1::/64 eui-64',
    ]);
    const mac = r1.macAddress ?? '';
    expect(mac).toMatch(/^50:50:00:00:00:/);
    // MAC 50:50:00:00:00:xx gives the interface identifier 5250:ff:fe00:xx.
    const xx = mac.slice(-2).replace(/^0/, '');
    expect(out.join('\n')).toContain(`2001:db8:1:0:5250:ff:fe00:${xx}/64`);
    expect(portV6(r1, 'GE0/0/1').ipv6Addresses).toEqual([]);
  });

  it('turns on forwarding, and "no ipv6 unicast-routing" turns it off again', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'R1', ['configure terminal', 'ipv6 unicast-routing']);
    expect(ipv6Of(dev(built, 'R1')).ipv6UnicastRouting).toBe(true);
    await typeCommands(built, 'R1', ['no ipv6 unicast-routing']);
    expect(ipv6Of(dev(built, 'R1')).ipv6UnicastRouting).toBe(false);
  });

  it('stores a static route in system view only, and shows the default route form', async () => {
    const built = buildLab(lab);
    const refused = await typeCommands(built, 'R1', ['ipv6 route 2001:db8:2::/64 2001:db8:12::2']);
    expect(refused.join('\n')).toContain('Type configure terminal first.');
    await typeCommands(built, 'R1', ['configure terminal', 'ipv6 route ::/0 2001:db8:12::2']);
    expect(hasIpv6Route(dev(built, 'R1'), '::/0', '2001:db8:12::2')).toBe(true);
    const routes = await typeCommands(built, 'R1', ['show ipv6 route']);
    expect(routes.join('\n')).toContain('S   ::/0 [1/0]');
  });

  it('gives an IPv6 route for each prefix only one next hop', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'R1', [
      'configure terminal',
      'ipv6 route 2001:db8:2::/64 2001:db8:12::2',
      'ipv6 route 2001:db8:2::/64 2001:db8:12::9',
    ]);
    expect(ipv6Of(dev(built, 'R1')).ipv6Routes).toEqual(['2001:db8:2::/64 2001:db8:12::9']);
    await typeCommands(built, 'R1', ['configure terminal', 'no ipv6 route 2001:db8:2::/64']);
    expect(ipv6Of(dev(built, 'R1')).ipv6Routes).toEqual([]);
  });
});

describe('IPv6 on a PC and ping', () => {
  it('sets the PC address and gateway', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'PC1', ['ipv6 address 2001:db8:1::10/64', 'ipv6 gateway 2001:db8:1::1']);
    expect(portV6(dev(built, 'PC1'), 'eth0').ipv6Addresses).toEqual(['2001:db8:1::10/64']);
    expect(ipv6Of(dev(built, 'PC1')).ipv6DefaultGateway).toBe('2001:db8:1::1');
  });

  it('times out with no route and replies after both routes and unicast routing', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    const ok = await typeCommands(built, 'PC1', ['ping 2001:db8:2::10']);
    expect(ok.join('\n')).toContain('Reply from 2001:db8:2::10');

    // Only R1 has its route: the request gets there, the reply has no way back.
    const half = buildLab(lab);
    await solve(half, lab.id);
    await typeCommands(half, 'R2', ['configure terminal', 'no ipv6 route 2001:db8:1::/64']);
    const fail = await typeCommands(half, 'PC1', ['ping 2001:db8:2::10']);
    expect(fail.join('\n')).toContain('Request time out');
    expect(fail.join('\n')).toContain('reply');
  });

  it('a router with unicast routing off does not forward', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    await typeCommands(built, 'R2', ['configure terminal', 'no ipv6 unicast-routing']);
    const out = await typeCommands(built, 'PC1', ['ping 2001:db8:2::10']);
    expect(out.join('\n')).toContain('does not forward');
  });

  it('a host without an address cannot ping', async () => {
    const built = buildLab(lab);
    const out = await typeCommands(built, 'PC2', ['ping 2001:db8:1::10']);
    expect(out.join('\n')).toContain('no IPv6 address');
  });

  it('ping6 walks the path and reports the devices it crossed', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    const topo = buildNetworkView(built.devices, built.cables).ipv6Topology;
    const result = ping6(topo, dev(built, 'PC1').id, '2001:db8:2::10');
    expect(result.ok).toBe(true);
    expect(result.path?.map((id) => built.devices.find((d) => d.id === id)?.hostname)).toEqual(['PC1', 'R1', 'R2', 'PC2']);
    const walk = forward(topo, dev(built, 'PC2').id, addrs('2001:db8:1::10'));
    expect(walk.ok).toBe(true);
  });
});

describe('running-config and saved topologies', () => {
  it('lists the IPv6 lines in the interface block and the device block', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    // The console path is not used here: the registry has no TS "show running-config" for this model
    // (the WASM engine answers it in the app). The formatter itself is what lists the lines.
    const out = formatCiscoRunningConfig(dev(built, 'R1')).join('\n');
    expect(out).toContain('ipv6 unicast-routing');
    expect(out).toContain(' ipv6 address 2001:db8:1::1/64');
    expect(out).toContain('ipv6 route 2001:db8:2::/64 2001:db8:12::2');
  });

  it('keeps IPv6 fields through a save and reopen', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    const saved = JSON.parse(JSON.stringify({ devices: built.devices, cables: built.cables }));
    const reopened = parseTopology(saved);
    expect(reopened.ok).toBe(true);
    if (!reopened.ok) return;
    const r1 = reopened.value.devices.find((d) => d.hostname === 'R1');
    expect(ipv6Of(r1 as NetworkDevice).ipv6UnicastRouting).toBe(true);
    expect(ipv6Of(r1 as NetworkDevice).ipv6Routes).toEqual(['2001:db8:2::/64 2001:db8:12::2']);
    expect(portV6(r1 as NetworkDevice, 'GE0/0/1').ipv6Addresses).toEqual(['2001:db8:1::1/64']);
  });

  it('opens an older topology that has no IPv6 fields', () => {
    const built = buildLab(lab);
    const saved = JSON.parse(JSON.stringify({ devices: built.devices, cables: built.cables }));
    const reopened = parseTopology(saved);
    expect(reopened.ok).toBe(true);
  });
});
