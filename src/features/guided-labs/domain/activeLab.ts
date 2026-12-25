import type { GuidedLab } from './types';

let active: GuidedLab | null = null;
const listeners = new Set<() => void>();

/** The lab being worked on; it survives closing and reopening the panel during the visit. */
export const getActiveLab = (): GuidedLab | null => active;

export function setActiveLab(lab: GuidedLab | null): void {
  active = lab;
  listeners.forEach((listener) => listener());
}

export function subscribeActiveLab(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
