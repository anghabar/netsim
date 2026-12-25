import { describe, expect, it } from 'vitest';
import { buildLab, LAB_FILE_IDS, readLab, readLabText, typeCommands } from './fixtures';

/** The words of a lab must fit the console of its devices and what the simulator does. */
describe('lab texts', () => {
  for (const id of LAB_FILE_IDS) {
    it(`${id}: names the configuration mode of its own command style`, () => {
      const lab = readLab(id);
      const models = lab.setup.devices.map((d) => d.model).filter((model) => model !== 'PC');
      const text = readLabText(id);
      if (models.length > 0 && models.every((model) => model.startsWith('Cisco'))) {
        expect(text).not.toMatch(/system[ -]view/i);
      }
      if (models.length > 0 && models.every((model) => model.startsWith('Huawei'))) {
        expect(text).not.toMatch(/configure terminal/i);
      }
    });
  }

  it('cli-vlans-trunk: a VLAN name is kept and the lab does not say otherwise', async () => {
    const built = buildLab(readLab('cli-vlans-trunk'));
    const output = await typeCommands(built, 'SW1', ['configure terminal', 'vlan 10', 'name Sales', 'end', 'show vlan brief']);
    expect(output.join('\n')).toContain('Sales');
    expect(readLabText('cli-vlans-trunk')).not.toContain('does not keep names');
  });
});
