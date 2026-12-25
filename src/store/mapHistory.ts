import type { NetworkCable, NetworkDevice } from '../types/NetworkTypes';
import type { Deleted } from './restoreDeleted';

const LIMIT = 50;

type Point = { x: number; y: number };

export type MapStep =
  | { kind: 'add-device'; device: NetworkDevice; cables: NetworkCable[] }
  | { kind: 'remove-device'; deleted: Deleted }
  | { kind: 'add-cable'; cable: NetworkCable }
  | { kind: 'remove-cable'; deleted: Deleted }
  | { kind: 'move'; id: string; from: Point; to: Point };

export interface MapHistory {
  quiet<T>(run: () => T): T;
  clear(): void;
  noteAddedDevice(device: NetworkDevice): void;
  noteAddedCable(cable: NetworkCable): void;
  noteMoved(id: string, from: Point, to: Point): void;
  noteRemovedDevice(deleted: Deleted): void;
  noteRemovedCables(deleted: Deleted): void;
  undo(apply: (step: MapStep, forward: boolean) => boolean): boolean;
  redo(apply: (step: MapStep, forward: boolean) => boolean): boolean;
  canUndo(): boolean;
  canRedo(): boolean;
}

export function createMapHistory(onChange: () => void): MapHistory {
  let past: MapStep[] = [];
  let future: MapStep[] = [];
  let quiet = 0;

  const push = (step: MapStep): void => {
    if (quiet > 0) return;
    const last = past[past.length - 1];
    if (step.kind === 'move' && last?.kind === 'move' && last.id === step.id) {
      last.to = step.to;
      future = [];
      onChange();
      return;
    }
    past.push(step);
    if (past.length > LIMIT) past.shift();
    future = [];
    onChange();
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
    noteMoved(id, from, to) {
      if (from.x === to.x && from.y === to.y) return;
      push({ kind: 'move', id, from, to });
    },
    noteRemovedDevice(deleted) {
      push({ kind: 'remove-device', deleted });
    },
    noteRemovedCables(deleted) {
      push({ kind: 'remove-cable', deleted });
    },
    undo(apply) {
      const step = past[past.length - 1];
      if (!step) return false;
      let ok = false;
      quiet += 1;
      try {
        ok = apply(step, false);
      } finally {
        quiet -= 1;
      }
      if (!ok) return false;
      past.pop();
      future.push(step);
      onChange();
      return true;
    },
    redo(apply) {
      const step = future[future.length - 1];
      if (!step) return false;
      let ok = false;
      quiet += 1;
      try {
        ok = apply(step, true);
      } finally {
        quiet -= 1;
      }
      if (!ok) return false;
      future.pop();
      past.push(step);
      onChange();
      return true;
    },
    canUndo() {
      return past.length > 0;
    },
    canRedo() {
      return future.length > 0;
    },
  };
}
