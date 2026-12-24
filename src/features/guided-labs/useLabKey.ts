import { useState, useSyncExternalStore } from 'react';
import { useNetworkStore } from '../../store/useNetworkStore';
import { isLabInProgress } from '../../store/topologyAutosave';
import { getActiveLab, subscribeActiveLab } from './domain/activeLab';
import { labOnCanvas } from './domain/labOnCanvas';
import { loadActiveLab } from './domain/progress';

/** Names the lab whose devices are on the canvas; it changes each time a lab is loaded. `null` outside labs. */
export function useLabKey(): string | null {
  const scenarioLab = useNetworkStore((state) =>
    isLabInProgress(state.currentLabSession) ? state.currentLabSession!.labId : null,
  );
  const devices = useNetworkStore((state) => state.devices);
  const startedLab = useSyncExternalStore(subscribeActiveLab, getActiveLab, getActiveLab);
  // After a reload the guided lab is only in the browser storage.
  const [savedLab] = useState(() => loadActiveLab(useNetworkStore.getState().runtime.storage));
  const lab = scenarioLab ?? labOnCanvas(devices.map((device) => device.hostname), startedLab ?? savedLab);
  return lab === null ? null : `${lab} ${devices[0]?.id}`;
}
