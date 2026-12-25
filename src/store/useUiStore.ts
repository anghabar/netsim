import { create } from 'zustand';

type ToastType = 'info' | 'error' | 'success';

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
  group?: ToastGroup;
  count?: number;
  action?: ToastAction;
}

/** A button inside a notice, such as "Undo". */
export interface ToastAction {
  label: string;
  run: () => void;
}

/** How long a notice stays; one with a button stays long enough to reach it. */
export const toastMs = (action?: ToastAction): number => (action ? 10000 : 4000);

/** Notices of one group that follow each other become one that counts them. */
export interface ToastGroup {
  key: string;
  many: (count: number) => string;
}

interface ActivityEntry {
  id: string;
  message: string;
  timestamp: number;
}

interface UiState {
  toasts: Toast[];
  zCounter: number;
  /** The device last selected on the map; a new object each time, so the Inspector follows it. */
  picked: { id: string } | null;
  windowZ: Record<string, number>;
  activityFeed: ActivityEntry[];
  addToast: (message: string, type?: ToastType, group?: ToastGroup, action?: ToastAction) => void;
  removeToast: (id: string) => void;
  bringToFront: (id: string) => number;
  logActivity: (message: string) => void;
  clearActivity: () => void;
}

const uuid = () => crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2);

export const useUiStore = create<UiState>((set) => ({
  picked: null,
  toasts: [],
  zCounter: 2000,
  windowZ: {},
  activityFeed: [],
  // One notice on the screen at a time. An error is not replaced by anything milder, and a
  // notice with a button stays its whole time: only an error is shown beside it.
  addToast: (message, type = 'info', group, action) => {
    const id = uuid();
    set(s => {
      const shown = s.toasts[0];
      const held = s.toasts.find((t) => t.action);
      if (!action && type !== 'error' && (held || shown?.type === 'error')) return {};
      if (!action && held) return { toasts: [held, { id, message, type, group, action }] };
      if (group && shown?.group?.key === group.key) {
        const count = (shown.count ?? 1) + 1;
        return { toasts: [{ id, message: group.many(count), type, group, count }] };
      }
      return { toasts: [{ id, message, type, group, action }] };
    });
    setTimeout(() => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })), toastMs(action));
  },
  removeToast: (id) => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })),
  bringToFront: (id: string) => {
    let nextZ: number;
    set(s => {
      nextZ = (s.zCounter || 2000) + 1;
      return { zCounter: nextZ, windowZ: { ...s.windowZ, [id]: nextZ } };
    });
    // @ts-ignore
    return nextZ!;
  },
  logActivity: (message: string) => {
    const entry = { id: uuid(), message, timestamp: Date.now() };
    set(s => ({ activityFeed: [entry, ...s.activityFeed].slice(0, 10) }));
  },
  clearActivity: () => set({ activityFeed: [] })
}));
