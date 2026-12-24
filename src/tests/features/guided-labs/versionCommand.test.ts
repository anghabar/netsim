import { describe, expect, it } from 'vitest';
import { version } from '../../../../package.json';
import { buildLab, readLab, typeCommands } from './fixtures';

const CASES: ReadonlyArray<readonly [string, string, string, string]> = [
  ['ospf-single-area', 'R1', 'Huawei-AR617', 'display version'],
  ['ospf-single-area', 'R1', 'Huawei-AR617', 'dis ver'],
  ['vlans-and-trunks', 'SW1', '', 'display version'],
  ['cli-ospf-single-area', 'R1', 'Cisco-ISR-4321', 'show version'],
  ['cli-vlans-trunk', 'SW1', 'Cisco-Catalyst-2960L', 'sh ver'],
];

describe('version command', () => {
  for (const [labId, host, model, command] of CASES) {
    it(`"${command}" on ${host} of ${labId} names NetSim, its version and the model`, async () => {
      const built = buildLab(readLab(labId));
      const device = built.devices.find((d) => d.hostname === host);
      const text = (await typeCommands(built, host, [command])).slice(1).join('\n');
      expect(text).toContain(`NetSim Community Edition ${version}`);
      expect(text).toContain(`Device model: ${model || device?.model}`);
      expect(text).not.toMatch(/copyright|software, version|uptime/i);
    });
  }
});
