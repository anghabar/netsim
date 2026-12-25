import { describe, expect, it } from 'vitest';
import { buildLab, readLab, solve, typeCommands } from './fixtures';
import type { Built } from './fixtures';
import { buildNetworkView } from '../../../features/guided-labs/domain/network';
import { withLineState } from '../../../utils/linkState';
import { portState } from '../../../utils/portState';
import { layoutByLinks } from '../../../utils/topology/linkLayout';
import { formatCiscoRunningConfig } from '../../../store/slices/cli/formatters';

const lab = (id: string): Built => buildLab(readLab(id));
const device = (built: Built, hostname: string) => built.devices.find((d) => d.hostname === hostname)!;
const row = (lines: string[], name: string): string => lines.find((l) => l.startsWith(name))!;

describe('the far end of a shut down port', () => {
  it('is down in every list of a Huawei style console and in the state the screens draw', async () => {
    const built = lab('static-routes');
    await typeCommands(built, 'R1', ['system-view', 'interface GE0/0/0', 'shutdown', 'return']);

    expect(row(await typeCommands(built, 'R2', ['display interface brief']), 'GE0/0/0')).toMatch(/DOWN\s+DOWN/);
    expect(await typeCommands(built, 'R2', ['display interface GE0/0/0'])).toContain('  Status: down');
    expect(await typeCommands(built, 'R2', ['display interface'])).toContain('  GE0/0/0 - down');

    const seen = withLineState(device(built, 'R2'), built.devices, built.cables);
    const port = seen.ports.find((p) => p.name === 'GE0/0/0')!;
    expect(portState(port)).toBe('down');
    // Only what is drawn changes: the saved port stays as its own owner left it.
    expect(device(built, 'R2').ports.find((p) => p.name === 'GE0/0/0')!.status).toBe('up');
  });

  it('is down in show ipv6 interface brief, and its network leaves show ipv6 route', async () => {
    const built = lab('ipv6-static-route');
    await solve(built, 'ipv6-static-route');
    await typeCommands(built, 'R1', ['configure terminal', 'interface GE0/0/0', 'shutdown', 'end']);
    expect(row(await typeCommands(built, 'R2', ['show ipv6 interface brief']), 'GE0/0/0')).toMatch(/down$/);
    expect((await typeCommands(built, 'R2', ['show ipv6 route'])).join('\n')).not.toContain('2001:db8:12::/64');
  });
});

describe('Cisco style wording', () => {
  it('suggests no Huawei command in privileged mode', async () => {
    const built = lab('cli-first-config');
    for (const command of ['?', 'help']) {
      const lines = await typeCommands(built, 'R1', [command]);
      expect(lines.map((l) => l.trim())).not.toContain('return');
    }
  });

  it('calls a VLAN interface Vlan in the running configuration and in the usage line', async () => {
    const built = lab('cli-routing-between-vlans');
    await solve(built, 'cli-routing-between-vlans');
    // The console shows the first 50 lines only, so the whole text is read from the formatter.
    const config = formatCiscoRunningConfig(device(built, 'SW1')).join('\n');
    expect(config).toContain('interface Vlan10');
    expect(config).not.toMatch(/vlanif/i);
    expect((await typeCommands(built, 'SW1', ['configure terminal', 'interface'])).join('\n')).not.toMatch(/vlanif/i);
  });

  it('names no Huawei mode when a DHCP pool is opened', async () => {
    const built = lab('cli-first-config');
    const lines = await typeCommands(built, 'R1', ['configure terminal', 'ip dhcp pool A']);
    expect(lines.join('\n')).not.toMatch(/IP pool view/);
    expect(device(built, 'R1').cliState.view).toBe('pool-view');
  });
});

describe('a VLAN interface', () => {
  const connected = (built: Built) =>
    buildNetworkView(built.devices, built.cables).routingTable(device(built, 'SW1')).map((r) => r.destination);

  it('is up only while a port of its VLAN is up', async () => {
    const built = lab('inter-vlan-routing');
    await typeCommands(built, 'SW1', ['system-view', 'vlan batch 10 20', 'interface vlanif10', 'ip address 192.0.2.1 24', 'quit']);
    let brief = await typeCommands(built, 'SW1', ['display ip interface brief']);
    expect(row(brief, 'Vlanif10')).toMatch(/down\s+down$/);
    expect(connected(built)).not.toContain('192.0.2.0');

    await typeCommands(built, 'SW1', ['interface GE0/0/1', 'port link-type access', 'port default vlan 10']);
    brief = await typeCommands(built, 'SW1', ['display ip interface brief']);
    expect(row(brief, 'Vlanif10')).toMatch(/up\s+up$/);
    expect(connected(built)).toContain('192.0.2.0');

    await typeCommands(built, 'SW1', ['shutdown']);
    brief = await typeCommands(built, 'SW1', ['display ip interface brief']);
    expect(row(brief, 'Vlanif10')).toMatch(/down\s+down$/);
    expect(connected(built)).not.toContain('192.0.2.0');
  });
});

describe('an address in a network another interface already has', () => {
  it('is refused, in the words of each console', async () => {
    const cisco = lab('cli-static-and-default');
    const refused = await typeCommands(cisco, 'R1', ['configure terminal', 'interface GE0/0/1', 'ip address 192.0.2.1 255.255.255.0', 'interface GE0/0/0', 'ip address 192.0.2.9 255.255.255.0']);
    expect(refused.join('\n')).toContain('% 192.0.2.0 overlaps with GE0/0/1');
    expect(device(cisco, 'R1').ports[0].config.ipAddress).not.toBe('192.0.2.9');

    const huawei = lab('static-routes');
    const lines = await typeCommands(huawei, 'R1', ['system-view', 'interface GE0/0/0', 'ip address 203.0.113.1 24', 'interface GE0/0/1', 'ip address 203.0.113.9 30']);
    expect(lines.join('\n')).toContain('Error: The address conflicts with the network of GE0/0/0.');
  });

  it('can be changed on the interface that holds it', async () => {
    const built = lab('static-routes');
    const lines = await typeCommands(built, 'R1', ['system-view', 'interface GE0/0/0', 'ip address 192.0.2.1 24', 'ip address 192.0.2.5 24']);
    expect(lines.join('\n')).not.toContain('Error');
  });
});

describe('the console', () => {
  it('forgets the interface when configuration mode is entered again', async () => {
    const built = lab('cli-first-config');
    await typeCommands(built, 'R1', ['configure terminal', 'interface GE0/0/0', 'configure terminal']);
    expect(device(built, 'R1').cliState.currentInterfaceId).toBeUndefined();
  });

  it('answers system-view with one line and no backticks', async () => {
    const lines = await typeCommands(lab('static-routes'), 'R1', ['system-view']);
    expect(lines.filter((l) => !/^[<[]/.test(l))).toEqual(['Enter system view, return user view with return command.']);
  });
});

describe('the layout search', () => {
  it('stays quick with six switches in a ring', () => {
    const cards = Array.from({ length: 6 }, (_, i) => ({ id: `s${i}`, kind: 'switch' as const, width: 640, height: 426 }));
    const links = cards.map((c, i) => ({ a: c.id, aPort: 22, b: `s${(i + 1) % 6}`, bPort: 23 }));
    const start = performance.now();
    layoutByLinks(cards, links);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
