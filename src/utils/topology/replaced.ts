/** True when devices appeared that were not there before: a new one, a lab, an import. */
export const topologyGrew = (before: readonly string[], after: readonly string[]): boolean =>
  after.some((id) => id !== '' && !before.includes(id));
