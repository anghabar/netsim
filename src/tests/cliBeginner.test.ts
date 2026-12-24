import { describe, expect, it } from 'vitest';
import { deviceFactory } from '../store/slices/createTopologySlice';
import { typeCommands } from './features/guided-labs/fixtures';

const make = (model: string) => {
  const device = deviceFactory(model, { x: 0, y: 0 });
  const type = async (...commands: string[]) =>
    (await typeCommands({ devices: [device], cables: [] }, device.hostname, commands)).join('\n');
  return { device, type };
};

describe('commands of a first course', () => {
  it.each([
    'ip address 192.0.2.10 255.255.255.0 192.0.2.1',
    'ip 192.0.2.10 255.255.255.0 192.0.2.1',
    'ipconfig 192.0.2.10 255.255.255.0 192.0.2.1',
    'ip address 192.0.2.10/24 192.0.2.1',
    'ip set 192.0.2.10 255.255.255.0 192.0.2.1',
  ])('sets a PC with "%s"', async (command) => {
    const pc = make('PC');
    await pc.type(command);
    expect(pc.device.ports[0].config).toMatchObject({ ipAddress: '192.0.2.10', subnetMask: 24 });
    expect(pc.device.defaultGateway).toBe('192.0.2.1');
    expect(await pc.type('ipconfig')).toContain('255.255.255.0');
  });

  it('refuses a broken address instead of storing it', async () => {
    const pc = make('PC');
    expect(await pc.type('ip address 192.0.2.300 255.255.255.0')).toContain('Error');
    expect(pc.device.ports[0].config.ipAddress).toBeUndefined();
  });

  it('configures a switch and lists it', async () => {
    const sw = make('Huawei-S5700-28TP');
    // On Huawei, `vlan 10` enters VLAN view, so the learner leaves it with quit before the interface.
    await sw.type('system-view', 'sysname SW1', 'vlan 10', 'quit', 'interface GE0/0/1', 'port link-type trunk');
    await sw.type('port trunk allow-pass vlan 10 to 12 20');
    expect(sw.device.hostname).toBe('SW1');
    expect(sw.device.ports[0].config.allowedVlans).toEqual([1, 10, 11, 12, 20]);
    expect(await sw.type('display current-configuration')).toContain('port trunk allow-pass vlan 1 10 11 12 20');
  });

  it('understands the Cisco spellings on a Cisco device', async () => {
    const sw = make('Cisco-Catalyst-2960L');
    await sw.type('enable', 'conf t', 'hostname S1', 'vlan 10', 'exit', 'interface g0/0/1');
    await sw.type('switchport mode access', 'switchport access vlan 10', 'exit');
    expect(sw.device.cliState.view).toBe('system-view');
    expect(sw.device.hostname).toBe('S1');
    expect(sw.device.ports[0].config).toMatchObject({ mode: 'access', vlan: 10 });
    await sw.type('interface g0/0/2', 'switchport mode trunk', 'switchport trunk allowed vlan 10,20', 'end');
    // IOS replaces the allowed list unless add or remove is given.
    expect(sw.device.ports[1].config).toMatchObject({ mode: 'trunk', allowedVlans: [10, 20] });
    expect(sw.device.cliState.view).toBe('user-view');
  });
});
