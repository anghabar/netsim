/** Width of the console window before the learner drags its edge: about a third of the screen. */
export const consoleWidth = (viewportWidth: number): number => Math.round(Math.max(420, Math.min(600, viewportWidth * 0.32)));
