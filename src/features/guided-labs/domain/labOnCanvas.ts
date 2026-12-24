import type { GuidedLab } from './types';

/** The guided lab whose devices are on the canvas, if any. */
export function labOnCanvas(hostnames: readonly string[], lab: GuidedLab | null): string | null {
  if (!lab) return null;
  const names = new Set(hostnames);
  return lab.setup.devices.every((spec) => names.has(spec.name)) ? lab.id : null;
}
