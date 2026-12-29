import { describe, expect, it } from 'vitest';
import { deviceFactory } from '../store/slices/createTopologySlice';
import { typeCommands } from './features/guided-labs/fixtures';
import { globalCommandRegistry } from '../store/slices/cli/commands/base/CommandRegistry';
import { typedCommandName } from '../store/slices/cli/typedCommandName';
import { initializeCommandRegistry } from '../store/slices/cli/CommandExecutor';

const linesOf = async (model: string, commands: readonly string[]): Promise<string> => {
  const device = deviceFactory(model, { x: 0, y: 0 });
  return (await typeCommands({ devices: [device], cables: [] }, device.hostname, commands)).join('\n');
};

const nearestOf = (output: string): string | null => {
  const line = output.split('\n').find((entry) => entry.startsWith('The nearest command on this device is: '));
  return line ? line.slice('The nearest command on this device is: '.length) : null;
};

describe('help when the simulator does not have a command', () => {
  it('names display vlan when a Huawei device is given a close misspelling', async () => {
    const out = await linesOf('Huawei-S5700-28TP', ['disply vlan']);
    expect(out).toContain("Error: Unrecognized command. Type '?' for help.");
    expect(out).toContain('This simulator does not have that command.');
    expect(nearestOf(out)).toBe('display vlan');
    const accepted = await linesOf('Huawei-S5700-28TP', ['display vlan']);
    expect(accepted).not.toContain("Error: Unrecognized command. Type '?' for help.");
  });

  it('names a real Cisco command when a Cisco device is given a close misspelling', async () => {
    const out = await linesOf('Cisco-Catalyst-2960L', ['shwo vlan']);
    expect(out).toContain('This simulator does not have that command.');
    const nearest = nearestOf(out);
    expect(nearest).toBeTruthy();
    const accepted = await linesOf('Cisco-Catalyst-2960L', [nearest!]);
    expect(accepted).not.toContain("Error: Unrecognized command. Type '?' for help.");
  });

  it('says the command is missing and names no command when nothing is close', async () => {
    const out = await linesOf('Huawei-S5700-28TP', ['foobar']);
    expect(out).toContain("Error: Unrecognized command. Type '?' for help.");
    expect(out).toContain('This simulator does not have that command.');
    expect(nearestOf(out)).toBeNull();
  });

  it('still names the command of this device when the line belongs to another vendor', async () => {
    const out = await linesOf('Huawei-S5700-28TP', ['show vlan']);
    expect(out).toContain('On this device the same thing is: display vlan');
    expect(out).not.toContain('This simulator does not have that command.');
  });

  it('does not say a real command is missing when only its first words are typed', async () => {
    for (const line of ['display', 'ip', 'port trunk', 'undo', 'port default', 'acl rule', 'display ospf']) {
      const out = await linesOf('Huawei-S5700-28TP', [line]);
      expect(out, line).toContain("Error: Unrecognized command. Type '?' for help.");
      expect(out, line).toContain('This command is incomplete.');
      expect(out, line).not.toContain('This simulator does not have that command.');
    }
  });

  it('treats every prefix of every registered command as incomplete, not missing', async () => {
    initializeCommandRegistry();
    const cases: { model: string; vendor: string }[] = [
      { model: 'Huawei-S5700-28TP', vendor: 'huawei' },
      { model: 'Cisco-Catalyst-2960L', vendor: 'cisco' },
    ];
    for (const { model, vendor } of cases) {
      const names = new Set<string>();
      for (const command of globalCommandRegistry.getCommandsForVendor(vendor)) {
        names.add(typedCommandName(command.name));
        for (const alias of command.aliases ?? []) names.add(alias);
      }
      expect(names.size).toBeGreaterThan(10);
      for (const name of names) {
        const words = name.trim().split(/\s+/);
        for (let n = 1; n < words.length; n += 1) {
          const line = words.slice(0, n).join(' ');
          const out = await linesOf(model, [line]);
          if (!out.includes("Error: Unrecognized command. Type '?' for help.")) continue;
          expect(out, `${vendor}: ${line}`).not.toContain('This simulator does not have that command.');
        }
      }
    }
  });
});
