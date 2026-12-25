/** The console docks on the right, so a tool panel moves left while one is open. */
export const panelSide = (openConsoles: number): 'left' | 'right' => (openConsoles > 0 ? 'left' : 'right');

/** How much of the right edge a tool panel of this width covers: none while it is docked on the left. */
export const coveredRight = (panelWidth: number, openConsoles: number): number =>
  panelSide(openConsoles) === 'right' ? panelWidth : 0;
