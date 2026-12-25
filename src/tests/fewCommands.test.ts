import { describe, expect, it } from 'vitest';
import { deviceTemplates } from '../components/UI/Sidebar';
import { hasFewCommands } from '../utils/fewCommands';
import type { SwitchModel } from '../types/NetworkTypes';

const few = (model: string): boolean => hasFewCommands({ vendor: 'NetSim', model: model as SwitchModel });

describe('devices that accept few commands', () => {
  it('are MikroTik and Aruba, and no Huawei or Cisco model', () => {
    const marked = deviceTemplates.filter((d) => few(d.model)).map((d) => d.model);
    expect(marked.sort()).toEqual(['Aruba-CX-6300', 'MikroTik-CCR2004', 'MikroTik-CRS326']);
  });

  it('come after the others in each group of the device list', () => {
    for (const category of ['routers', 'switches']) {
      const flags = deviceTemplates.filter((d) => d.category === category).map((d) => few(d.model));
      expect(flags).toEqual([...flags].sort((a, b) => Number(a) - Number(b)));
    }
  });
});
