import { describe, expect, it } from 'vitest';
import { commandStylesOf } from '../../../features/guided-labs/domain/commandStyle';
import type { GuidedLab } from '../../../features/guided-labs/domain/types';

const labWith = (models: string[]): Pick<GuidedLab, 'setup'> => ({
  setup: { devices: models.map((model, i) => ({ name: `D${i}`, model })), links: [], ports: [] } as unknown as GuidedLab['setup'],
});

describe('command style of a guided lab', () => {
  it('is IOS for Cisco devices, VRP for Huawei devices, both when mixed, none for PCs only', () => {
    expect(commandStylesOf(labWith(['Cisco-ISR-4321', 'PC']))).toEqual(['ios']);
    expect(commandStylesOf(labWith(['Huawei-AR617', 'PC']))).toEqual(['vrp']);
    expect(commandStylesOf(labWith(['Cisco-ISR-4321', 'Huawei-AR617']))).toEqual(['ios', 'vrp']);
    expect(commandStylesOf(labWith(['PC', 'PC']))).toEqual([]);
  });
});
