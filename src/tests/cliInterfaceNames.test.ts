import { describe, expect, it } from 'vitest';
import { deviceFactory } from '../store/slices/createTopologySlice';
import { typeCommands } from './features/guided-labs/fixtures';

describe('interface names', () => {
  it.each(['GE0/0/1', 'ge0/0/1', 'GigabitEthernet0/0/1', 'GigabitEthernet 0/0/1', 'gi0/0/1', 'g0/0/1'])(
    'accepts %s',
    async (name) => {
      const device = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 });
      const built = { devices: [device], cables: [] };
      await typeCommands(built, device.hostname, ['system-view', `interface ${name}`]);
      expect(device.cliState.currentInterfaceId).toBe(device.ports[0].id);
    },
  );

  it('moves from one interface to another without quitting', async () => {
    const device = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 });
    const built = { devices: [device], cables: [] };
    await typeCommands(built, device.hostname, ['system-view', 'interface GE0/0/1', 'interface GE0/0/2']);
    expect(device.cliState.currentInterfaceId).toBe(device.ports[1].id);
  });

  it('still refuses a port that does not exist', async () => {
    const device = deviceFactory('Huawei-S5700-28TP', { x: 0, y: 0 });
    const built = { devices: [device], cables: [] };
    const out = await typeCommands(built, device.hostname, ['system-view', 'interface GigabitEthernet9/9/9']);
    expect(out.join(' ')).toContain('Interface not found');
  });
});
