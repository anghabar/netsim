/** The console docks on the right, so a tool panel moves left while one is open. */
export const panelSide = (openConsoles: number): 'left' | 'right' => (openConsoles > 0 ? 'left' : 'right');

/** The width of a tool panel, as FeaturePanelHost draws it: the whole screen on a phone. */
export const toolPanelWidth = (viewport: number): number => (viewport < 768 ? Math.min(viewport, 448) : 380);

/** How much of the right edge a tool panel covers: none while it is shut or docked on the left. */
export const coveredRight = (panelOpen: boolean, openConsoles: number, viewport: number): number =>
  panelOpen && panelSide(openConsoles) === 'right' ? toolPanelWidth(viewport) : 0;
