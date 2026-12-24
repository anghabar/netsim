import { describe, expect, it } from 'vitest';
import { deviceFactory } from '../store/slices/createTopologySlice';
import { typeCommands } from './features/guided-labs/fixtures';

describe('Cisco show commands', () => {
  it.each([
    'enable',
    'show ip route',
    'sh ip route',
    'show ip interface brief',
    'sh ip int br',
    'show vlan brief',
    'show running-config',
    'sh run',
    'write memory',
    'wr',
  ])('accepts "%s"', async (command) => {
    const router = deviceFactory('Cisco-ISR-4321', { x: 0, y: 0 });
    const out = await typeCommands({ devices: [router], cables: [] }, router.hostname, [command]);
    expect(out.join(' ')).not.toContain('Unrecognized');
  });

  it('lists addresses and static routes in the running configuration', async () => {
    const router = deviceFactory('Cisco-ISR-4321', { x: 0, y: 0 });
    const built = { devices: [router], cables: [] };
    await typeCommands(built, router.hostname, ['conf t', 'interface g0/0/0', 'ip address 192.0.2.1 255.255.255.0']);
    await typeCommands(built, router.hostname, ['exit', 'ip route 198.51.100.0 255.255.255.0 192.0.2.2', 'end']);
    const out = (await typeCommands(built, router.hostname, ['show running-config'])).join('\n');
    expect(out).toContain('ip address 192.0.2.1 255.255.255.0');
    expect(out).toContain('ip route 198.51.100.0 255.255.255.0 192.0.2.2');
  });
});
