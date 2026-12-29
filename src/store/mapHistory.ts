import type { NetworkCable, NetworkDevice } from '../types/NetworkTypes';
import type { Deleted } from './restoreDeleted';

const LIMIT = 50;

type Point = { x: number; y: number };

export type MapMove = { id: string; from: Point; to: Point };

export type MapStep =
  | { kind: 'add-device'; device: NetworkDevice; cables: NetworkCable[] }
  | { kind: 'remove-device'; deleted: Deleted }
  | { kind: 'add-cable'; cable: NetworkCable }
  | { kind: 'remove-cable'; deleted: Deleted }
  | { kind: 'move'; moves: MapMove[] };

export interface MapHistory {
  quiet<T>(run: () => T): T;
  clear(): void;
  noteAddedDevice(device: NetworkDevice): void;
  noteAddedCable(cable: NetworkCable): void;
  noteMoved(moves: readonly MapMove[]): void;
  noteRemovedDevice(deleted: Deleted): void;
  noteRemovedCables(deleted: Deleted): void;
  dropRemoved(deleted: Deleted): void;
  adoptRestored(deleted: Deleted): void;
  removedDeviceIds(): string[];
  undo(apply: (step: MapStep, forward: boolean) => boolean): boolean;
  redo(apply: (step: MapStep, forward: boolean) => boolean): boolean;
  canUndo(): boolean;
  canRedo(): boolean;
}

const moved = (move: MapMove): boolean => move.from.x !== move.to.x || move.from.y !== move.to.y;

const isRemoved = (step: MapStep, deleted: Deleted): boolean =>
  (step.kind === 'remove-device' || step.kind === 'remove-cable') && step.deleted === deleted;

export function createMapHistory(onChange: () => void): MapHistory {
  let past: MapStep[] = [];
  let future: MapStep[] = [];
  let quiet = 0;

  const push = (step: MapStep): void => {
    if (quiet > 0) return;
    past.push(step);
    if (past.length > LIMIT) past.shift();
    future = [];
    onChange();
  };

  const dropFrom = (steps: MapStep[], deleted: Deleted): boolean => {
    const at = steps.findIndex((step) => isRemoved(step, deleted));
    if (at < 0) return false;
    steps.splice(at, 1);
    onChange();
    return true;
  };

  return {
    quiet(run) {
      quiet += 1;
      try {
        return run();
      } finally {
        quiet -= 1;
      }
    },
    clear() {
      past = [];
      future = [];
      onChange();
    },
    noteAddedDevice(device) {
      push({ kind: 'add-device', device, cables: [] });
    },
    noteAddedCable(cable) {
      push({ kind: 'add-cable', cable });
    },
    noteMoved(moves) {
      const changed = moves.filter(moved).map((move) => ({
        id: move.id,
        from: { x: move.from.x, y: move.from.y },
        to: { x: move.to.x, y: move.to.y },
      }));
      if (changed.length === 0) return;
      push({ kind: 'move', moves: changed });
    },
    noteRemovedDevice(deleted) {
      push({ kind: 'remove-device', deleted });
    },
    noteRemovedCables(deleted) {
      push({ kind: 'remove-cable', deleted });
    },
    dropRemoved(deleted) {
      if (dropFrom(past, deleted)) return;
      dropFrom(future, deleted);
    },
    adoptRestored(deleted) {
      const restored = deleted.device?.value;
      if (!restored) return;
      for (const step of [...past, ...future]) {
        if (step.kind !== 'remove-device' || !step.deleted.device) continue;
        if (step.deleted.device.value.id === restored.id) continue;
        if (!step.deleted.survivors.includes(restored.id)) {
          step.deleted.survivors = [...step.deleted.survivors, restored.id];
        }
        if (!step.deleted.before.some((device) => device.id === restored.id)) {
          const fromBefore = deleted.before.find((device) => device.id === restored.id) ?? restored;
          step.deleted.before = [...step.deleted.before, fromBefore];
        }
        for (const cable of deleted.cables) {
          const touches = cable.sourceDeviceId === step.deleted.device.value.id
            || cable.targetDeviceId === step.deleted.device.value.id;
          if (touches && !step.deleted.cables.some((item) => item.id === cable.id)) {
            step.deleted.cables = [...step.deleted.cables, cable];
          }
        }
        const gone = step.deleted.device.value;
        step.deleted.before = step.deleted.before.map((device) => {
          if (device.id !== gone.id && device.id !== restored.id) return device;
          const source = deleted.before.find((item) => item.id === device.id);
          return source ?? device;
        });
      }
    },
    removedDeviceIds() {
      const ids: string[] = [];
      for (const step of [...past, ...future]) {
        if (step.kind === 'remove-device' && step.deleted.device) ids.push(step.deleted.device.value.id);
      }
      return ids;
    },
    undo(apply) {
      while (past.length > 0) {
        const step = past[past.length - 1];
        let ok = false;
        quiet += 1;
        try {
          ok = apply(step, false);
        } finally {
          quiet -= 1;
        }
        past.pop();
        if (!ok) {
          onChange();
          continue;
        }
        future.push(step);
        onChange();
        return true;
      }
      return false;
    },
    redo(apply) {
      while (future.length > 0) {
        const step = future[future.length - 1];
        let ok = false;
        quiet += 1;
        try {
          ok = apply(step, true);
        } finally {
          quiet -= 1;
        }
        future.pop();
        if (!ok) {
          onChange();
          continue;
        }
        past.push(step);
        onChange();
        return true;
      }
      return false;
    },
    canUndo() {
      return past.length > 0;
    },
    canRedo() {
      return future.length > 0;
    },
  };
}
