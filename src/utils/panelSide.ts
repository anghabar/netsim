/** The console docks on the right, so a tool panel moves left while one is open. */
export const panelSide = (openConsoles: number): 'left' | 'right' => (openConsoles > 0 ? 'left' : 'right');
