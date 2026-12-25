import { describe, expect, it } from 'vitest';
import { createNetworkStore } from '../store/useNetworkStore';
import type { SwitchModel } from '../types/NetworkTypes';
import { defaultHostname } from '../utils/topology/defaultHostname';

describe('default names of devices added by hand', () => {
  it('gives short names by kind and counts each kind on its own', () => {
    const store = createNetworkStore();
    store.getState().replaceTopology({ devices: [], cables: [] });
    const names = ['Huawei-S5700-28TP', 'Huawei-AR617', 'PC', 'PC', 'Cisco-Catalyst-9300', 'AP-POE', 'PHONE-VOIP'].map(
      (model) => store.getState().addDevice(model as SwitchModel).hostname,
    );
    expect(names).toEqual(['SW1', 'R1', 'PC1', 'PC2', 'SW2', 'AP1', 'Phone1']);
  });

  it('takes the lowest free number and ignores case', () => {
    expect(defaultHostname('PC', 'PC', ['pc1', 'PC3'])).toBe('PC2');
  });
});
