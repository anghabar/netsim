/** Left edge of a menu that opens under its button and stays inside the screen. */
export const menuLeft = (anchorLeft: number, menuWidth: number, viewportWidth: number, margin = 8): number =>
  Math.max(margin, Math.min(anchorLeft, viewportWidth - menuWidth - margin));
