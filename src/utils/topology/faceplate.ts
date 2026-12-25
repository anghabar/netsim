/**
 * Where the sockets of a switch or router stand on its faceplate. The card and
 * the layout of the labs both read it. Pure.
 */

/** Width of the column of one socket. */
export const PORT_PITCH = 24;
/** The lower row stands half a step to the side, so that two cables of a column are not one line. */
export const ROW_SHIFT = 12;
/** Extra room before the SFP cages. */
export const SFP_GAP = 12;
/** From the left edge of the card to the first column. */
export const FACE_LEFT = 14;
/** Up to this number of ports, a device has one row. */
const ONE_ROW = 6;

export interface FaceCell<P> {
  port: P;
  /** Printed under the socket. */
  label: string;
  /** Room on its left, beyond the column. */
  gap: number;
}

const shortName = (name: string, sfp: boolean): string => `${sfp ? 'X' : ''}${name.split('/').pop() ?? name}`;

/** One or two rows: odd ports above and even ports below, copper first and SFP after a gap. */
export function faceRows<P extends { name: string; type?: string }>(ports: readonly P[]): FaceCell<P>[][] {
  const count = ports.length <= ONE_ROW ? 1 : 2;
  const rows: FaceCell<P>[][] = Array.from({ length: count }, () => []);
  const groups = [ports.filter((p) => p.type !== 'SFP'), ports.filter((p) => p.type === 'SFP')];
  let column = 0;
  groups.forEach((group, sfp) => {
    if (group.length === 0) return;
    const gap = sfp === 1 && column > 0 ? SFP_GAP : 0;
    group.forEach((port, i) => {
      rows[i % count].push({ port, label: shortName(port.name, sfp === 1), gap: i < count ? gap : 0 });
    });
    column += Math.ceil(group.length / count);
  });
  return rows;
}

/** Middle of each socket, from the left edge of the card, and its row, in the order of the port list. */
export function socketPlaces(ports: readonly { name: string; type?: string }[]): { x: number; row: number }[] {
  const places = ports.map(() => ({ x: FACE_LEFT + PORT_PITCH / 2, row: 0 }));
  faceRows(ports).forEach((row, at) => {
    let x = FACE_LEFT + at * ROW_SHIFT;
    for (const cell of row) {
      x += cell.gap;
      places[ports.indexOf(cell.port)] = { x: x + PORT_PITCH / 2, row: at };
      x += PORT_PITCH;
    }
  });
  return places;
}

/** The width the sockets take, with the same margin on both sides. */
export function faceWidth(ports: readonly { name: string; type?: string }[]): number {
  const places = socketPlaces(ports);
  const right = Math.max(0, ...places.map((place) => place.x + PORT_PITCH / 2));
  return right + FACE_LEFT;
}
