import { useNetworkStore } from '../../store/useNetworkStore';

/** Starts a scenario lab. The catalogue is loaded first: `startLab` ignores an id it does not know. */
export function openScenarioLab(id: string): void {
  if (useNetworkStore.getState().availableLabs.length === 0) useNetworkStore.getState().loadLabs();
  useNetworkStore.getState().startLab(id, false);
}
