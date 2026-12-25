import { describe, expect, it } from 'vitest';
import { faceplatePorts } from '../../../components/Network/Rack/faceplatePorts';
import { buildNetworkView } from '../../../features/guided-labs/domain/network';
import type { NetworkDevice } from '../../../types/NetworkTypes';
import { buildLab, readLab, typeCommands, type Built } from './fixtures';

const router = (built: Built, name: string): NetworkDevice => built.devices.find((d) => d.hostname === name)!;
const connected = (built: Built, name: string): string[] =>
  buildNetworkView(built.devices, built.cables)
    .routingTable(router(built, name))
    .filter((r) => r.proto === 'Direct')
    .map((r) => `${r.destination}/${r.mask}`);

describe('connected routes', () => {
  it('are listed for interfaces that come configured in a lab', async () => {
    const built = buildLab(readLab('static-routes'));
    expect(connected(built, 'R1').length).toBeGreaterThan(0);
    const vrp = await typeCommands(built, 'R1', ['display ip routing-table']);
    expect(vrp.some((l) => /^\d+\.\d+\.\d+\.\d+\/\d+\s+Direct\s+0\s+0\s/.test(l))).toBe(true);
    const ios = buildLab(readLab('cli-static-and-default'));
    const out = await typeCommands(ios, 'R1', ['show ip route']);
    expect(out.some((l) => /^C \S+\/\d+\s+is directly connected, \S+/.test(l))).toBe(true);
  });

  it('follow an address typed in the console, and go away with shutdown', async () => {
    const built = buildLab(readLab('cli-static-and-default'));
    const port = router(built, 'R1').ports.find((p) => p.connectedCableId)!;
    const enter = ['configure terminal', `interface ${port.name}`];
    await typeCommands(built, 'R1', [...enter, 'ip address 172.31.9.1 255.255.255.0', 'end']);
    expect(connected(built, 'R1')).toContain('172.31.9.0/24');
    await typeCommands(built, 'R1', [...enter, 'shutdown', 'end']);
    expect(connected(built, 'R1')).not.toContain('172.31.9.0/24');
    const brief = await typeCommands(built, 'R1', ['show ip interface brief']);
    expect(brief.find((l) => l.startsWith(`${port.name} `))).toMatch(/administratively down\s+down/);
    await typeCommands(built, 'R1', [...enter, 'no shutdown', 'end']);
    expect(connected(built, 'R1')).toContain('172.31.9.0/24');
  });

  it('a shut down port is dark in the rack and down at both ends', async () => {
    const built = buildLab(readLab('static-routes'));
    const r1 = router(built, 'R1');
    const cable = built.cables.find((c) => c.sourceDeviceId === r1.id || c.targetDeviceId === r1.id)!;
    const mine = cable.sourceDeviceId === r1.id ? cable.sourcePortId : cable.targetPortId;
    const otherDevice = built.devices.find((d) => d.id === (cable.sourceDeviceId === r1.id ? cable.targetDeviceId : cable.sourceDeviceId))!;
    const other = cable.sourceDeviceId === r1.id ? cable.targetPortId : cable.sourcePortId;
    const port = r1.ports.find((p) => p.id === mine)!;
    const lit = (device: NetworkDevice, id: string): boolean =>
      faceplatePorts(router(built, device.hostname), built.cables, 24, built.devices).find((p) => p.port.id === id)!.linked;
    expect(lit(r1, mine)).toBe(true);

    await typeCommands(built, 'R1', ['system-view', `interface ${port.name}`, 'shutdown', 'return']);
    expect(lit(r1, mine)).toBe(false);
    expect(lit(otherDevice, other)).toBe(false);
    const brief = await typeCommands(built, 'R1', ['display ip interface brief']);
    expect(brief.find((l) => l.startsWith(`${port.name} `))).toMatch(/\*down\s+down$/);
  });

  it('do not satisfy a check that asks for a static route', () => {
    const built = buildLab(readLab('static-routes'));
    expect(connected(built, 'R1').length).toBeGreaterThan(0);
    expect((router(built, 'R1').routingTable ?? []).filter((r) => r.proto === 'Static')).toEqual([]);
  });
});
