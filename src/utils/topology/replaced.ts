/** True when a whole new topology was loaded (a lab, an import), not when a device was added or removed. */
export const topologyReplaced = (before: readonly string[], after: readonly string[]): boolean =>
  after.length > 1 && !after.some((id) => before.includes(id));
