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

describe("no command passes off invented hardware facts as real", () => {
  const INVENTED = /serial|uptime|up time|licen[cs]e|firmware|bootrom|copyright|software, version/i;
  const COMMANDS = [
    "show version", "display version", "display device", "display esn", "display license", "show inventory",
    "show license", "/system resource print", "show running-config", "display current-configuration",
    "show interfaces", "display interface brief", "display alarms", "display lldp neighbor",
  ];

  it.each(["static-routes", "cli-static-and-default"])("on the router of %s", async (id) => {
    const output = await typeCommands(buildLab(readLab(id)), "R1", COMMANDS);
    // The echo of the typed command starts with the prompt; only the answers matter.
    expect(output.filter((line) => !/^(<R1>|R1#)/.test(line) && INVENTED.test(line))).toEqual([]);
  });
});
