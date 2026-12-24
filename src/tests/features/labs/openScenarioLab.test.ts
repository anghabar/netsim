import { describe, expect, it } from 'vitest';

import { ALL_LABS } from '../../../data/labs/index';
import { openScenarioLab } from '../../../features/guided-labs/openScenarioLab';
import { useNetworkStore } from '../../../store/useNetworkStore';

describe('opening a scenario lab from the guided-lab panel', () => {
  it('starts that lab even though the labs window was never opened', () => {
    expect(useNetworkStore.getState().availableLabs).toHaveLength(0);
    for (const lab of ALL_LABS) {
      openScenarioLab(lab.id);
      const state = useNetworkStore.getState();
      expect(state.currentLabSession?.labId).toBe(lab.id);
      expect(state.devices.length).toBeGreaterThan(0);
      state.resetLab();
    }
  });
});
