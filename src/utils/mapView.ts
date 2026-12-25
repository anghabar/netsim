/** Whether the learner moved or zoomed the map since it was last fitted by itself. */
export const FIT_REQUEST = 'netsim:fit-map';

let moved = false;

export const mapMoved = (): boolean => moved;
export const markMapMoved = (): void => {
  moved = true;
};
export const resetMapMoved = (): void => {
  moved = false;
};
/** The learner asks for the whole topology again. */
export const requestMapFit = (): void => {
  moved = false;
  window.dispatchEvent(new Event(FIT_REQUEST));
};
