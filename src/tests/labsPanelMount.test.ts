import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_LABS } from '../data/labs/index';
import { openScenarioLab } from '../features/guided-labs/openScenarioLab';
import { useNetworkStore } from '../store/useNetworkStore';

describe('labs panel while a scenario lab is running', () => {
  it('starts a scenario lab with the labs window closed', () => {
    openScenarioLab(ALL_LABS[0].id);
    const state = useNetworkStore.getState();
    expect(state.currentLabSession?.labId).toBe(ALL_LABS[0].id);
    expect(state.showLabsPanel).toBe(false);
    state.resetLab();
  });

  it('keeps the labs panel mounted for that running lab', () => {
    const app = readFileSync(join(__dirname, '../App.tsx'), 'utf8');
    expect(app).toContain('(showLabsPanel || currentLabSession)');
    expect(app).toContain('LabsPanelEnhanced');
  });
});
