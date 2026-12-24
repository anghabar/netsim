import { describe, expect, it } from 'vitest';
import { isIosStyle } from '../../../utils/viewText';
import { LAB_FILE_IDS, buildLab, readLab, typeCommands, type Built } from './fixtures';

/** Commands of each configuration mode, typed where they do not belong. */
const WORDS = [
  '?',
  'ip address 192.0.2.9 255.255.255.0',
  'ipv6 address 2001:db8::1/64',
  'ipv6 unicast-routing',
  'ipv6 route 2001:db8:2::/64 2001:db8:12::2',
  'ip route 203.0.113.0 255.255.255.0 192.0.2.2',
  'ip route-static 203.0.113.0 24 192.0.2.2',
  'ip nat inside',
  'shutdown',
  'description x',
  'router-id 1.1.1.1',
  'network 192.0.2.0 0.0.0.255 area 0',
  'no network 192.0.2.0 0.0.0.255 area 0',
  'vlan 10',
  'save',
];

const MODES: Array<{ ios: string[]; vrp: string[] }> = [
  { ios: [], vrp: [] },
  { ios: ['configure terminal'], vrp: ['system-view'] },
  { ios: ['configure terminal', 'interface GE0/0/0'], vrp: ['system-view', 'interface GE0/0/0'] },
];

describe('error and help texts name the commands of their own console style', () => {
  it('for every router and switch of the labs', async () => {
    const wrong: string[] = [];
    const seen = new Set<string>();
    for (const id of LAB_FILE_IDS) {
      for (const device of buildLab(readLab(id)).devices.filter((d) => d.type !== 'PC' && d.vendor !== 'PC')) {
        if (seen.has(device.model)) continue;
        seen.add(device.model);
        const ios = isIosStyle(device);
        const banned = ios ? /system-view|interface-view|system view|interface view/i : /configure terminal/i;
        for (const mode of MODES) {
          for (const word of WORDS) {
            const built: Built = buildLab(readLab(id));
            await typeCommands(built, device.hostname, ios ? mode.ios : mode.vrp);
            const out = (await typeCommands(built, device.hostname, [word])).slice(1);
            const hit = out.find((line) => banned.test(line));
            if (hit) wrong.push(`${device.model} "${word}": ${hit}`);
          }
        }
      }
    }
    expect(seen.size).toBeGreaterThan(1);
    expect(wrong).toEqual([]);
  });

  it('says what to type first', async () => {
    const built = buildLab(readLab('cli-first-config'));
    const out = await typeCommands(built, 'R1', ['ip address 192.0.2.1 255.255.255.0']);
    expect(out).toContain('Error: Type configure terminal, then interface <name>, first.');
    const router = await typeCommands(built, 'R1', ['router-id 1.1.1.1']);
    expect(router).toContain('Error: Type configure terminal, then router ospf 1, first.');
  });
});
