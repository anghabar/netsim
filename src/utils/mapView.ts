/** Whether the learner moved or zoomed the map since it was last fitted by itself. */
export const FIT_REQUEST = 'netsim:fit-map';
/** The map finished a pan or zoom gesture. */
export const MAP_DRAG_END = 'netsim:map-drag-end';

let moved = false;
let dragging = false;

export const mapMoved = (): boolean => moved;
export const mapDragging = (): boolean => dragging;
export const markMapMoved = (): void => {
  moved = true;
};
export const setMapDragging = (value: boolean): void => {
  dragging = value;
  if (!value) window.dispatchEvent(new Event(MAP_DRAG_END));
};
export const resetMapMoved = (): void => {
  moved = false;
};
/** The learner asks for the whole topology again. */
export const requestMapFit = (): void => {
  moved = false;
  window.dispatchEvent(new Event(FIT_REQUEST));
};
