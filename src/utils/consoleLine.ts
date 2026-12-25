/** An output line picked by a tap, with its text so that a cleared console drops it. */
export interface PickedLine {
  device: string;
  index: number;
  text: string;
}

/** The index of the picked line, while it is still in the console on screen. */
export function pickedIndex(picked: PickedLine | null, device: string | null, logs: string[]): number | null {
  if (!picked || picked.device !== device || logs[picked.index] !== picked.text) return null;
  return picked.index;
}
