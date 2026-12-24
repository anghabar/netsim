/**
 * DHCP in the Cisco IOS form: ip dhcp pool, network, default-router, dns-server, ip dhcp excluded-address.
 */

import { describe, it, expect, beforeAll } from 'vitest';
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

describe('DHCP in the Cisco IOS form', () => {
  beforeAll(() => {
    initializeCommandRegistry();
  });

  it('serves a pool written with ip dhcp pool and excludes the range given to ip dhcp excluded-address', async () => {
    const router = createMockDevice({
      id: 'R1', hostname: 'R1', vendor: 'Cisco', model: 'Cisco-2911', type: 'Router',
      ports: [port('Gi0/0', '10.0.0.1', 24)],
    });
    const sw = createMockDevice({
      id: 'SW1', hostname: 'SW1', vendor: 'Cisco', model: 'Cisco-2960', type: 'Switch',
      ports: [port('Fa0/1'), port('Fa0/2')],
    });
    const pc = createMockDevice({
      id: 'PC1', hostname: 'PC1', vendor: 'PC', model: 'PC', type: 'PC', ports: [port('eth0')],
    });
    let devices: NetworkDevice[] = [router, sw, pc];
    const cables: NetworkCable[] = [
      { id: 'c1', type: 'Copper', sourceDeviceId: 'R1', sourcePortId: 'Gi0/0', targetDeviceId: 'SW1', targetPortId: 'Fa0/1' } as NetworkCable,
      { id: 'c2', type: 'Copper', sourceDeviceId: 'PC1', sourcePortId: 'eth0', targetDeviceId: 'SW1', targetPortId: 'Fa0/2' } as NetworkCable,
    ];

    const run = async (id: string, line: string): Promise<string> => {
      const device = devices.find((d) => d.id === id) as NetworkDevice;
      const result = await executeCliCommand(line, device, devices, cables, (cid) => devices.find((d) => d.id === cid), () => {}, []);
      if (result.device) {
        const updated = result.device;
        devices = devices.map((d) => (d.id === id ? updated : d));
      }
      result.deviceUpdates?.forEach((updated, otherId) => {
        devices = devices.map((d) => (d.id === otherId ? updated : d));
      });
      return result.output.join('\n');
    };

    // Cisco configuration mode is the system-view of the simulator
    (devices.find((d) => d.id === 'R1') as NetworkDevice).cliState.view = 'system-view';
    await run('R1', 'service dhcp');
    await run('R1', 'ip dhcp pool LAN');
    await run('R1', 'network 10.0.0.0 255.255.255.0');
    await run('R1', 'default-router 10.0.0.1');
    await run('R1', 'dns-server 8.8.8.8');
    await run('R1', 'ip dhcp excluded-address 10.0.0.1 10.0.0.10');

    const lease = await run('PC1', 'dhclient');
    expect(lease).toContain('DHCP ACK: 10.0.0.11/24');

    const config = await run('R1', 'show running-config');
    expect(config).toContain('service dhcp');
    expect(config).toContain('ip dhcp excluded-address 10.0.0.1 10.0.0.10');
    expect(config).toContain('ip dhcp pool LAN');
    expect(config).toContain(' network 10.0.0.0 255.255.255.0');
    expect(config).toContain(' default-router 10.0.0.1');
    expect(config).toContain(' dns-server 8.8.8.8');
    expect(devices.find((d) => d.id === 'PC1')?.ports[0].config.ipAddress).toBe('10.0.0.11');
  });
});
