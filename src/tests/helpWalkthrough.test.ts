import { describe, expect, it } from 'vitest';
import { deviceFactory } from '../store/slices/createTopologySlice';
import { typeCommands } from './features/guided-labs/fixtures';

const helpOf = async (model: string): Promise<string> => {
  const device = deviceFactory(model, { x: 0, y: 0 });
  const lines = await typeCommands({ devices: [device], cables: [] }, device.hostname, ['?']);
  return lines.join('\n');
};

describe('console help from user view', () => {
  it('tells a Huawei switch to type system-view and then interface', async () => {
    const text = await helpOf('Huawei-S5700-28TP');
    expect(text).toMatch(/system-view/);
    expect(text).toMatch(/interface <name>/);
  });

  it('tells a Cisco switch to type configure terminal and then interface', async () => {
    const text = await helpOf('Cisco-Catalyst-9300');
    expect(text).toMatch(/configure terminal/);
    expect(text).toMatch(/interface <name>/);
  });
});
