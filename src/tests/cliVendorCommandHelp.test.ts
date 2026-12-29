import { describe, expect, it } from 'vitest';
import { deviceFactory } from '../store/slices/createTopologySlice';
import { typeCommands } from './features/guided-labs/fixtures';

const linesOf = async (model: string, commands: readonly string[]): Promise<string> => {
  const device = deviceFactory(model, { x: 0, y: 0 });
  return (await typeCommands({ devices: [device], cables: [] }, device.hostname, commands)).join('\n');
};

const suggestionOf = (output: string): string => {
  const line = output.split('\n').find((entry) => entry.startsWith('On this device the same thing is: '));
  if (!line) throw new Error(`no suggestion in:\n${output}`);
  return line.slice('On this device the same thing is: '.length);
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

  it('names show access-lists when a Cisco device is given display acl', async () => {
    const out = await linesOf('Cisco-Catalyst-2960L', ['display acl']);
    expect(out).toContain('On this device the same thing is: show access-lists');
    expect(out).not.toContain('ios show access-lists');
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
    expect(out).toContain('This simulator does not have that command.');
    expect(out).not.toContain('On this device the same thing is:');
    expect(out).not.toContain('This simulator has no command on this device that does the same.');
  });

  it('still runs a command this device already knows', async () => {
    const out = await linesOf('Huawei-S5700-28TP', ['display vlan']);
    expect(out).not.toContain('Unrecognized');
    expect(out).toContain('Total VLANs:');
  });

  it('accepts every suggested command on the device that was given the foreign one', async () => {
    const cases: ReadonlyArray<{ model: string; setup: readonly string[]; foreign: string }> = [
      { model: 'Huawei-S5700-28TP', setup: [], foreign: 'show ip route' },
      { model: 'Cisco-Catalyst-2960L', setup: [], foreign: 'display ip routing-table' },
      { model: 'Huawei-S5700-28TP', setup: [], foreign: 'show vlan' },
      { model: 'Cisco-Catalyst-2960L', setup: [], foreign: 'display vlan' },
      { model: 'Huawei-S5700-28TP', setup: [], foreign: '/ip route print' },
      { model: 'Huawei-S5700-28TP', setup: ['system-view'], foreign: 'ip route 192.0.2.0 255.255.255.0 192.0.2.1' },
      { model: 'Huawei-S5700-28TP', setup: [], foreign: 'configure terminal' },
      { model: 'Huawei-S5700-28TP', setup: [], foreign: 'show running-config' },
      { model: 'Cisco-Catalyst-2960L', setup: [], foreign: 'display acl' },
      { model: 'Cisco-ISR-4321', setup: ['configure terminal'], foreign: 'undo ip route-static 192.0.2.0 255.255.255.0 192.0.2.1' },
      { model: 'Huawei-S5700-28TP', setup: ['system-view'], foreign: 'no ip route 192.0.2.0 255.255.255.0 192.0.2.1' },
    ];

    for (const item of cases) {
      const help = await linesOf(item.model, [...item.setup, item.foreign]);
      const suggested = suggestionOf(help);
      expect(suggested.startsWith('ios ')).toBe(false);
      const accepted = await linesOf(item.model, [...item.setup, suggested]);
      expect(accepted, `${item.model} rejected ${suggested}`).not.toContain('Unrecognized command');
    }
  });

  it('does not suggest the Huawei undo form on a Cisco device', async () => {
    const out = await linesOf('Cisco-ISR-4321', [
      'configure terminal',
      'undo ip route-static 192.0.2.0 255.255.255.0 192.0.2.1',
    ]);
    expect(out).toContain("Error: Unrecognized command. Type '?' for help.");
    expect(out).toContain('On this device the same thing is: no ip route');
    expect(suggestionOf(out)).toBe('no ip route');
  });

  it('still removes a Cisco static route with no ip route', async () => {
    const out = await linesOf('Cisco-ISR-4321', [
      'configure terminal',
      'ip route 192.0.2.0 255.255.255.0 192.0.2.1',
      'no ip route 192.0.2.0 255.255.255.0 192.0.2.1',
      'end',
      'show ip route',
    ]);
    expect(out).not.toContain('Unrecognized command');
    expect(out).toContain('No routing entries.');
  });
});
