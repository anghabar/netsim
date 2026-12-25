import { useNetworkStore } from './useNetworkStore';
import { useUiStore } from './useUiStore';

import { restoredNetwork, type Deleted } from './restoreDeleted';

export type { Deleted };

/** Puts back what one deletion removed. False when the network changed too much for that. */
export function restoreDeleted(deleted: Deleted): boolean {
  const { devices, cables } = useNetworkStore.getState();
  const next = restoredNetwork(deleted, devices, cables);
  if (!next) return false;
  useNetworkStore.setState(next);
  return true;
}

function offerUndo(message: string, name: string): void {
  const { addToast } = useUiStore.getState();
  addToast(message, 'info', undefined, {
    label: 'Undo',
    run: () => {
      if (!useNetworkStore.getState().undoMap()) addToast(`${name} could not be restored: the network changed`, 'error');
    },
  });
}

/** Deletes a device and its cables, and offers to put them back. */
export function deleteDevice(id: string): void {
  const { devices, cables, removeDevice } = useNetworkStore.getState();
  const index = devices.findIndex((d) => d.id === id);
  if (index < 0) return;
  const value = devices[index];
  const gone = cables.filter((c) => c.sourceDeviceId === id || c.targetDeviceId === id);
  const deleted = {
    device: { value, index },
    cables: gone,
    before: devices,
    survivors: devices.filter((d) => d.id !== id).map((d) => d.id),
  };
  const store = useNetworkStore.getState();
  store.withMapHistoryQuiet(() => removeDevice(id));
  store.noteRemovedDevice(deleted);
  offerUndo(`${value.hostname} deleted`, value.hostname);
}

/** Deletes cables, and offers to put them back. Cables that are already gone are ignored. */
export function deleteCables(ids: readonly string[]): void {
  const { devices, cables, removeCable } = useNetworkStore.getState();
  const gone = cables.filter((c) => ids.includes(c.id));
  if (gone.length === 0) return;
  const deleted = { cables: gone, before: devices, survivors: devices.map((d) => d.id) };
  const store = useNetworkStore.getState();
  store.withMapHistoryQuiet(() => gone.forEach((c) => removeCable(c.id)));
  store.noteRemovedCables(deleted);
  const name = gone.length === 1 ? 'Cable' : `${gone.length} cables`;
  offerUndo(`${name} deleted`, name);
}
