/**
 * When the map may move by itself. A fit waits for its panel to settle. A press, drag or
 * zoom made while it waits drops it, so the card under the pointer stays where it is. A fit
 * that has to show new devices is not dropped: it waits until the pointer is let go.
 */
export function createFitGate(settleMs: number) {
  let fit = () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  let mustShow = false;
  let due = false;
  const held = new Set<number>();

  const stop = () => {
    clearTimeout(timer);
    timer = undefined;
  };

  const schedule = (run: () => void, newDevices = false) => {
    fit = run;
    mustShow ||= newDevices;
    due = false;
    stop();
    timer = setTimeout(() => {
      timer = undefined;
      if (held.size > 0) {
        due = true;
        return;
      }
      mustShow = false;
      fit();
    }, settleMs);
  };

  /** The person used the map. */
  const touched = () => {
    if (mustShow) return;
    due = false;
    stop();
  };

  return {
    schedule,
    touched,
    press(pointer: number) {
      held.add(pointer);
      touched();
    },
    release(pointer: number) {
      held.delete(pointer);
      if (held.size === 0 && due) schedule(fit);
    },
    cancel: stop,
  };
}
