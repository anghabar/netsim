/** True when devices appeared that were not there before: a new one, a lab, an import. */
export const topologyGrew = (before: readonly string[], after: readonly string[]): boolean =>
  after.some((id) => id !== '' && !before.includes(id));

/**
 * Off-screen nodes are skipped only in very large topologies: a skipped node
 * has no measured size, and fitting the view then leaves it out.
 */
export const rendersOnlyVisible = (devices: number): boolean => devices >= 100;
