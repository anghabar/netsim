/** Width of the console window before the learner drags its edge: about a third of the screen. */
export function consoleWidth(viewportWidth: number): number {
  const width = Math.round(Math.max(420, Math.min(600, viewportWidth * 0.32)));
  // From a tablet up, leave room for a lab window beside it. A phone gives it the whole width.
  return viewportWidth < 768 ? width : Math.min(width, viewportWidth - 380);
}
