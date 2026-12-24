/**
 * The control that gets the focus on Tab inside a modal dialog. `current` is -1
 * when the focus is on none of the dialog's controls.
 */
export function nextInCycle(current: number, count: number, backwards: boolean): number {
  if (current < 0) return backwards ? count - 1 : 0;
  return (current + (backwards ? count - 1 : 1)) % count;
}
