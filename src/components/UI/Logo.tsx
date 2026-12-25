/** The NetSim mark: the two lines on 14 x 11 cells. Only whole multiples of a cell, so the squares stay sharp. */
const LINES =
  'M1 7h1v2h-1zM1 11h1v2h-1zM2 6h1v2h-1zM2 10h1v2h-1zM3 5h1v2h-1zM3 9h1v2h-1zM4 4h1v2h-1zM4 8h1v2h-1zM5 3h1v2h-1zM5 7h1v2h-1zM6 3h1v2h-1zM6 7h1v2h-1zM7 4h1v2h-1zM7 8h1v2h-1zM8 5h1v2h-1zM8 9h1v2h-1zM9 6h1v2h-1zM9 10h1v2h-1zM10 6h1v2h-1zM10 10h1v2h-1zM11 5h1v2h-1zM11 9h1v2h-1zM12 4h1v2h-1zM12 8h1v2h-1zM13 3h1v2h-1zM13 7h1v2h-1zM14 2h1v2h-1zM14 6h1v2h-1z';

export function Logo({ cell = 3 }: { cell?: 3 | 4 }) {
  return (
    <svg
      width={14 * cell}
      height={11 * cell}
      viewBox="1 2 14 11"
      shapeRendering="crispEdges"
      className="text-logo"
      style={{ flex: 'none' }}
      aria-hidden="true"
    >
      <path fill="currentColor" d={LINES} />
    </svg>
  );
}
