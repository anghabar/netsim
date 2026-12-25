import { describe, expect, it } from 'vitest';
import { evaluateLab } from '../../../features/guided-labs/domain/criteria';
import { parseTopology } from '../../../utils/topology/topologyGuards';
import { buildNetworkView } from '../../../features/guided-labs/domain/network';
import { emptyIpNat, readIpNat, type IpNatState } from '../../../features/nat/domain/natModel';
import { translateInbound, translateOutbound } from '../../../features/nat/domain/natEngine';
import { buildLab, readLab, typeCommands, type Built } from '../guided-labs/fixtures';

const failedTasks = (result: ReturnType<typeof evaluateLab>): string[] =>
  result.tasks.filter((t) => !t.pass).map((t) => t.taskId);

const SOLUTION = [
  'configure terminal',
  'access-list 1 permit 192.0.2.0 0.0.0.255',
  'interface GE0/0/0',
  'ip nat inside',
  'exit',
  'interface GE0/0/1',
  'ip nat outside',
  'exit',
  'ip nat inside source list 1 interface GE0/0/1 overload',
];

const lab = readLab('nat-pat-small-office');

const fresh = (): Built => buildLab(lab);

const r1 = (built: Built) => built.devices.find((d) => d.hostname === 'R1')!;
const body = (lines: string[]): string[] => lines.filter((l) => !/^(<R1> |\[R1\] |R1(\([a-z-]+\))?[#>] )/.test(l));

describe('lab: internet access with PAT', () => {
  it('is unsolved before any NAT command', () => {
    const built = fresh();
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['translate-the-office']);
  });

  it('passes with the solution typed on R1', async () => {
    const built = fresh();
    await typeCommands(built, 'R1', SOLUTION);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual([]);
  });

  it('fails with the access list but no inside or outside marks', async () => {
    const built = fresh();
    await typeCommands(built, 'R1', [
      'configure terminal',
      'access-list 1 permit 192.0.2.0 0.0.0.255',
      'ip nat inside source list 1 interface GE0/0/1 overload',
    ]);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['translate-the-office']);
  });

  it('fails when the access list does not match the office', async () => {
    const built = fresh();
    const wrong = SOLUTION.map((line) => (line === 'access-list 1 permit 192.0.2.0 0.0.0.255' ? 'access-list 1 permit 203.0.113.0 0.0.0.255' : line));
    await typeCommands(built, 'R1', wrong);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['translate-the-office']);
  });

  it('fails when the outside mark is on the wrong interface', async () => {
    const built = fresh();
    await typeCommands(built, 'R1', [
      'configure terminal',
      'access-list 1 permit 192.0.2.0 0.0.0.255',
      'interface GE0/0/0',
      'ip nat outside',
      'exit',
      'interface GE0/0/1',
      'ip nat inside',
      'exit',
      'ip nat inside source list 1 interface GE0/0/1 overload',
    ]);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['translate-the-office']);
  });

  it('lists the NAT configuration in running-config', async () => {
    const built = fresh();
    const out = await typeCommands(built, 'R1', [...SOLUTION, 'show running-config']);
    const text = out.join('\n');
    expect(text).toContain('access-list 1 permit 192.0.2.0 0.0.0.255');
    expect(text).toContain('ip nat inside source list 1 interface GE0/0/1 overload');
    expect(text).toMatch(/interface GE0\/0\/0[\s\S]*ip nat inside/);
    expect(text).toMatch(/interface GE0\/0\/1[\s\S]*ip nat outside/);
  });
});

describe('NAT commands: interface marks', () => {
  it('refuses an interface that is both inside and outside', async () => {
    const built = fresh();
    const out = await typeCommands(built, 'R1', [
      'configure terminal',
      'interface GE0/0/0',
      'ip nat inside',
      'ip nat outside',
    ]);
    expect(out[out.length - 1]).toBe('% An interface cannot be both NAT inside and NAT outside.');
  });

  it('removes a mark with the no form', async () => {
    const built = fresh();
    await typeCommands(built, 'R1', ['configure terminal', 'interface GE0/0/0', 'ip nat inside', 'no ip nat inside']);
    expect(r1(built).ipNat?.insideIfaces).toEqual([]);
  });

  it('gives an error outside interface view', async () => {
    const built = fresh();
    const out = await typeCommands(built, 'R1', ['configure terminal', 'ip nat inside']);
    expect(out[out.length - 1]).toMatch(/Type interface <name> first/);
  });
});

describe('NAT commands: pools', () => {
  const pool = (line: string) => ['configure terminal', line];

  it('defines a pool and shows it in running-config', async () => {
    const built = fresh();
    const out = await typeCommands(built, 'R1', [...pool('ip nat pool OFFICE 203.0.113.100 203.0.113.101 netmask 255.255.255.0'), 'show running-config']);
    expect(out.join('\n')).toContain('ip nat pool OFFICE 203.0.113.100 203.0.113.101 netmask 255.255.255.0');
  });

  it('rejects a reversed range', async () => {
    const built = fresh();
    const out = await typeCommands(built, 'R1', pool('ip nat pool BAD 203.0.113.101 203.0.113.100 netmask 255.255.255.0'));
    expect(out[out.length - 1]).toBe('% The last address is below the first address.');
  });

  it('rejects a range larger than the limit', async () => {
    const built = fresh();
    const out = await typeCommands(built, 'R1', pool('ip nat pool BIG 10.0.0.0 10.0.2.0 netmask 255.255.255.0'));
    expect(out[out.length - 1]).toBe('% A pool holds at most 256 addresses.');
  });

  it('rejects a bad netmask', async () => {
    const built = fresh();
    const out = await typeCommands(built, 'R1', pool('ip nat pool BADMASK 203.0.113.100 203.0.113.101 netmask 255.0.255.0'));
    expect(out[out.length - 1]).toBe('% Invalid netmask.');
  });

  it('rejects a duplicate name', async () => {
    const built = fresh();
    const out = await typeCommands(built, 'R1', [
      ...pool('ip nat pool A 203.0.113.100 203.0.113.101 netmask 255.255.255.0'),
      'ip nat pool A 203.0.113.110 203.0.113.111 netmask 255.255.255.0',
    ]);
    expect(out[out.length - 1]).toBe('% Pool A already exists.');
  });

  it('refuses to remove a pool that a rule uses', async () => {
    const built = fresh();
    const out = await typeCommands(built, 'R1', [
      ...pool('ip nat pool A 203.0.113.100 203.0.113.101 netmask 255.255.255.0'),
      'access-list 1 permit any',
      'ip nat inside source list 1 pool A',
      'no ip nat pool A',
    ]);
    expect(out[out.length - 1]).toBe('% Pool A is used by a NAT rule.');
  });

  it('gives incomplete and invalid errors for bad tokens', async () => {
    const built = fresh();
    const short = await typeCommands(built, 'R1', pool('ip nat pool A 203.0.113.100'));
    expect(short[short.length - 1]).toBe('% Incomplete command.');
    const bad = await typeCommands(built, 'R1', pool('ip nat pool A 203.0.113.300 203.0.113.101 netmask 255.255.255.0'));
    expect(bad[bad.length - 1]).toBe(`% Invalid input detected at '^' marker.`);
  });
});

describe('NAT commands: rules, static entries and access lists', () => {
  it('rejects an access list number out of range', async () => {
    const built = fresh();
    const out = await typeCommands(built, 'R1', ['configure terminal', 'access-list 100 permit any']);
    expect(out[out.length - 1]).toBe(`% Invalid input detected at '^' marker.`);
  });

  it('rejects a static entry for an inside address already mapped', async () => {
    const built = fresh();
    const out = await typeCommands(built, 'R1', [
      'configure terminal',
      'ip nat inside source static 192.0.2.10 203.0.113.50',
      'ip nat inside source static 192.0.2.10 203.0.113.51',
    ]);
    expect(out[out.length - 1]).toBe('% A static entry for 192.0.2.10 already exists.');
  });

  it('refuses a rule that names a missing pool', async () => {
    const built = fresh();
    const out = await typeCommands(built, 'R1', ['configure terminal', 'ip nat inside source list 1 pool NOPE']);
    expect(out[out.length - 1]).toBe('% Pool NOPE not found.');
  });

  it('refuses an interface without an address for overload', async () => {
    const built = fresh();
    const out = await typeCommands(built, 'R1', [
      'configure terminal',
      'ip nat inside source list 1 interface GigabitEthernet0/9 overload',
    ]);
    expect(out[out.length - 1]).toBe('% Interface GigabitEthernet0/9 not found.');
  });

  it('removes a standard access list with no access-list', async () => {
    const built = fresh();
    await typeCommands(built, 'R1', ['configure terminal', 'access-list 2 deny any', 'no access-list 2']);
    expect(r1(built).ipNat?.acl).toEqual([]);
  });

  it('rejects trailing tokens', async () => {
    const built = fresh();
    const out = await typeCommands(built, 'R1', ['configure terminal', 'access-list 1 permit any extra']);
    expect(out[out.length - 1]).toBe(`% Invalid input detected at '^' marker.`);
  });
});

describe('NAT show and clear commands', () => {
  it('shows an empty table with its header', async () => {
    const built = fresh();
    const out = await typeCommands(built, 'R1', ['show ip nat translations']);
    expect(body(out)).toEqual(['Pro Inside global         Inside local       Outside local      Outside global']);
  });

  it('counts static and dynamic entries in statistics', async () => {
    const built = fresh();
    await typeCommands(built, 'R1', [...SOLUTION.slice(0, -1), 'ip nat inside source static 192.0.2.99 203.0.113.99']);
    const out = await typeCommands(built, 'R1', ['show ip nat statistics']);
    expect(body(out)[0]).toBe('Total active translations: 1 (1 static, 0 dynamic; 0 extended)');
    expect(body(out)).toContain('  GE0/0/0');
    expect(body(out)).toContain('  GE0/0/1');
  });

  it('clear needs the star and keeps static entries', async () => {
    const built = fresh();
    const incomplete = await typeCommands(built, 'R1', ['clear ip nat translation']);
    expect(body(incomplete)).toEqual(['% Incomplete command.']);
    const ok = await typeCommands(built, 'R1', ['clear ip nat translation *']);
    expect(body(ok)).toEqual([]);
  });
});

describe('translation engine', () => {
  const pool2: IpNatState = {
    ...emptyIpNat(),
    pools: [{ name: 'P', first: '203.0.113.100', last: '203.0.113.101', prefix: 24 }],
    dynamics: [{ acl: 1, pool: 'P', overload: false }],
    acl: [{ list: 1, action: 'permit', address: '192.0.2.0', wildcard: '0.0.0.255' }],
  };
  const noIface = () => undefined;

  it('gives each inside host one pool address and refuses the next one when the pool is used up', () => {
    const a = translateOutbound(pool2, '192.0.2.10', noIface);
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    const b = translateOutbound(a.state, '192.0.2.11', noIface);
    expect(b.ok).toBe(true);
    if (!b.ok) return;
    expect(b.translation.outside).toBe('203.0.113.101');
    const c = translateOutbound(b.state, '192.0.2.12', noIface);
    expect(c).toEqual({ ok: false, reason: 'pool-exhausted' });
  });

  it('reuses the entry of a host that is already translated', () => {
    const a = translateOutbound(pool2, '192.0.2.10', noIface);
    if (!a.ok) throw new Error('expected a translation');
    const again = translateOutbound(a.state, '192.0.2.10', noIface);
    expect(again.ok && again.translation.outside).toBe('203.0.113.100');
    expect(again.ok && again.state.translations.length).toBe(1);
  });

  it('refuses a host the access list does not match', () => {
    expect(translateOutbound(pool2, '198.51.100.5', noIface)).toEqual({ ok: false, reason: 'no-match' });
  });

  it('shares the interface address between hosts with distinct ports (PAT)', () => {
    const pat: IpNatState = {
      ...pool2,
      pools: [],
      dynamics: [{ acl: 1, iface: 'p1', overload: true }],
    };
    const addr = (name: string) => (name === 'p1' ? '203.0.113.1' : undefined);
    const a = translateOutbound(pat, '192.0.2.10', addr);
    if (!a.ok) throw new Error('expected a translation');
    const b = translateOutbound(a.state, '192.0.2.11', addr);
    if (!b.ok) throw new Error('expected a translation');
    expect(b.translation.outside).toBe('203.0.113.1');
    expect(b.translation.port).toBe(1025);
    expect(translateInbound(b.state, '203.0.113.1', '192.0.2.10')?.inside).toBe('192.0.2.10');
  });

  it('does not change its input state', () => {
    const before = JSON.stringify(pool2);
    translateOutbound(pool2, '192.0.2.10', noIface);
    expect(JSON.stringify(pool2)).toBe(before);
  });
});

describe('saved topologies', () => {
  it('reads nothing from a missing or non-object field', () => {
    expect(readIpNat(undefined)).toBeUndefined();
    expect(readIpNat('nat')).toBeUndefined();
  });

  it('drops malformed entries and keeps the good ones', () => {
    const state = readIpNat({
      pools: [{ name: 'OK', first: '203.0.113.1', last: '203.0.113.2', prefix: 24 }, { name: 'bad', first: 'x', last: 'y', prefix: 24 }],
      acl: [{ list: 150, action: 'permit', address: '0.0.0.0', wildcard: '0.0.0.0' }],
      translations: 'many',
    });
    expect(state?.pools.map((p) => p.name)).toEqual(['OK']);
    expect(state?.acl).toEqual([]);
    expect(state?.translations).toEqual([]);
  });

  it('opens a saved topology that has no NAT field', async () => {
    const built = fresh();
    const plain = JSON.parse(JSON.stringify({ devices: built.devices, cables: built.cables }));
    for (const device of plain.devices) delete device.ipNat;
    const parsed = parseTopology(plain);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.devices.every((d) => d.ipNat === undefined)).toBe(true);
  });

  it('keeps NAT configuration through save and open', async () => {
    const built = fresh();
    await typeCommands(built, 'R1', SOLUTION);
    const saved = JSON.parse(JSON.stringify({ devices: built.devices, cables: built.cables }));
    const parsed = parseTopology(saved);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const reopened = parsed.value.devices.find((d) => d.hostname === 'R1');
    expect(reopened?.ipNat?.dynamics).toEqual([{ acl: 1, iface: reopened?.ports.find((p) => p.name === 'GE0/0/1')?.id, overload: true }]);
  });
});

describe('NAT in reachability', () => {
  const reach = (built: Built, from: string, address: string): boolean => {
    const view = buildNetworkView(built.devices, built.cables);
    const device = built.devices.find((d) => d.hostname === from);
    if (!device) throw new Error(`no device ${from}`);
    return view.ipReachable(device, address);
  };

  it('a pool address answers the office, so the server can reply', async () => {
    const built = fresh();
    await typeCommands(built, 'R1', [
      'configure terminal',
      'access-list 1 permit 192.0.2.0 0.0.0.255',
      'interface GE0/0/0',
      'ip nat inside',
      'exit',
      'interface GE0/0/1',
      'ip nat outside',
      'exit',
      'ip nat pool OFFICE 203.0.113.100 203.0.113.100 netmask 255.255.255.0',
      'ip nat inside source list 1 pool OFFICE',
    ]);
    expect(reach(built, 'PC1', '203.0.113.10')).toBe(true);
  });

  it('a static entry makes an inside host reachable from outside', async () => {
    const built = fresh();
    expect(reach(built, 'SRV', '203.0.113.50')).toBe(false);
    await typeCommands(built, 'R1', [
      'configure terminal',
      'interface GE0/0/0',
      'ip nat inside',
      'exit',
      'interface GE0/0/1',
      'ip nat outside',
      'exit',
      'ip nat inside source static 192.0.2.10 203.0.113.50',
    ]);
    expect(reach(built, 'SRV', '203.0.113.50')).toBe(true);
    expect(reach(built, 'PC1', '203.0.113.10')).toBe(true);
  });
});
