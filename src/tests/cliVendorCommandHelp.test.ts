import { describe, expect, it } from 'vitest';
import { deviceFactory } from '../store/slices/createTopologySlice';
import { typeCommands } from './features/guided-labs/fixtures';

const linesOf = async (model: string, commands: readonly string[]): Promise<string> => {
  const device = deviceFactory(model, { x: 0, y: 0 });
  return (await typeCommands({ devices: [device], cables: [] }, device.hostname, commands)).join('\n');
};

describe('help when a command belongs to another vendor', () => {
  it('names the Huawei routing command when a Huawei device is given the Cisco one', async () => {
    const out = await linesOf('Huawei-S5700-28TP', ['show ip route']);
    expect(out).toContain("Error: Unrecognized command. Type '?' for help.");
    expect(out).toContain('On this device the same thing is: display ip routing-table');
  });

  it('names the Cisco routing command when a Cisco device is given the Huawei one', async () => {
    const out = await linesOf('Cisco-Catalyst-2960L', ['display ip routing-table']);
    expect(out).toContain("Error: Unrecognized command. Type '?' for help.");
    expect(out).toContain('On this device the same thing is: show ip route');
  });

  it('names display vlan when a Huawei device is given show vlan', async () => {
    const out = await linesOf('Huawei-S5700-28TP', ['show vlan']);
    expect(out).toContain('On this device the same thing is: display vlan');
  });

  it('names show vlan brief when a Cisco device is given display vlan', async () => {
    const out = await linesOf('Cisco-Catalyst-2960L', ['display vlan']);
    expect(out).toContain('On this device the same thing is: show vlan brief');
  });

  it('names the Huawei routing command when a Huawei device is given the MikroTik one', async () => {
    const out = await linesOf('Huawei-S5700-28TP', ['/ip route print']);
    expect(out).toContain('On this device the same thing is: display ip routing-table');
  });

  it('names ip route-static when a Huawei device is given Cisco ip route', async () => {
    const out = await linesOf('Huawei-S5700-28TP', [
      'system-view',
      'ip route 192.0.2.0 255.255.255.0 192.0.2.1',
    ]);
    expect(out).toContain('On this device the same thing is: ip route-static');
  });

  it('names system-view when a Huawei device is given configure terminal', async () => {
    const out = await linesOf('Huawei-S5700-28TP', ['configure terminal']);
    expect(out).toContain('On this device the same thing is: system-view');
  });

  it('names display current-configuration when a Huawei device is given show running-config', async () => {
    const out = await linesOf('Huawei-S5700-28TP', ['show running-config']);
    expect(out).toContain('On this device the same thing is: display current-configuration');
  });

  it('says there is no equivalent when this device has none for that command', async () => {
    const out = await linesOf('Huawei-S5700-28TP', ['/routing ospf neighbor print']);
    expect(out).toContain("Error: Unrecognized command. Type '?' for help.");
    expect(out).toContain('This simulator has no command on this device that does the same.');
    expect(out).not.toContain('On this device the same thing is:');
  });

  it('adds no extra line when the word is not a command of another vendor', async () => {
    const out = await linesOf('Huawei-S5700-28TP', ['foobar']);
    expect(out).toContain("Error: Unrecognized command. Type '?' for help.");
    expect(out).not.toContain('On this device the same thing is:');
    expect(out).not.toContain('This simulator has no command on this device that does the same.');
  });

  it('still runs a command this device already knows', async () => {
    const out = await linesOf('Huawei-S5700-28TP', ['display vlan']);
    expect(out).not.toContain('Unrecognized');
    expect(out).toContain('Total VLANs:');
  });
});
