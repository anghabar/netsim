/** The small drawings of the devices in the tool dock: rectangles on a 4 px grid, one silhouette for each kind. */
export type SpriteKind = 'router' | 'switch' | 'pc' | 'ap' | 'phone' | 'module';

const Rect = ({ x, y, w, h, c }: { x: number; y: number; w: number; h: number; c: string }) => (
  <rect x={x} y={y} width={w} height={h} fill={`var(--${c})`} />
);

const DRAWINGS: Record<SpriteKind, React.ReactNode> = {
  router: (
    <>
      <Rect x={8} y={0} w={4} h={16} c="ink" />
      <Rect x={36} y={0} w={4} h={16} c="ink" />
      <Rect x={4} y={0} w={12} h={4} c="red" />
      <Rect x={32} y={0} w={12} h={4} c="red" />
      <Rect x={0} y={16} w={48} h={20} c="ink" />
      <Rect x={4} y={20} w={40} h={12} c="orange" />
      <Rect x={8} y={24} w={4} h={4} c="ink" />
      <Rect x={16} y={24} w={4} h={4} c="ink" />
      <Rect x={28} y={24} w={12} h={4} c="ink" />
    </>
  ),
  switch: (
    <>
      <Rect x={0} y={8} w={48} h={24} c="ink" />
      <Rect x={4} y={12} w={40} h={16} c="sky" />
      <Rect x={8} y={20} w={8} h={4} c="ink" />
      <Rect x={20} y={20} w={8} h={4} c="ink" />
      <Rect x={32} y={20} w={8} h={4} c="ink" />
    </>
  ),
  pc: (
    <>
      <Rect x={8} y={0} w={32} h={28} c="ink" />
      <Rect x={12} y={4} w={24} h={20} c="plum" />
      <Rect x={16} y={8} w={4} h={4} c="cream" />
      <Rect x={28} y={8} w={4} h={4} c="cream" />
      <Rect x={20} y={16} w={8} h={4} c="cream" />
      <Rect x={20} y={28} w={8} h={4} c="ink" />
      <Rect x={12} y={32} w={24} h={4} c="ink" />
    </>
  ),
  ap: (
    <>
      <Rect x={8} y={4} w={32} h={4} c="ink" />
      <Rect x={4} y={8} w={4} h={4} c="ink" />
      <Rect x={40} y={8} w={4} h={4} c="ink" />
      <Rect x={16} y={12} w={16} h={4} c="ink" />
      <Rect x={12} y={16} w={4} h={4} c="ink" />
      <Rect x={32} y={16} w={4} h={4} c="ink" />
      <Rect x={8} y={24} w={32} h={12} c="ink" />
      <Rect x={12} y={28} w={24} h={4} c="green" />
    </>
  ),
  phone: (
    <>
      <Rect x={4} y={4} w={16} h={32} c="ink" />
      <Rect x={8} y={8} w={8} h={24} c="mauve" />
      <Rect x={16} y={12} w={28} h={24} c="ink" />
      <Rect x={24} y={16} w={16} h={8} c="sky" />
      <Rect x={24} y={28} w={4} h={4} c="cream" />
      <Rect x={32} y={28} w={4} h={4} c="cream" />
    </>
  ),
  module: (
    <>
      <Rect x={4} y={12} w={40} h={16} c="ink" />
      <Rect x={8} y={16} w={24} h={8} c="mauve" />
      <Rect x={36} y={16} w={4} h={8} c="straw" />
    </>
  ),
};

/** A PC can show how its link is: the screen colour and the face change together. */
const FACES = {
  up: (
    <>
      <Rect x={12} y={4} w={24} h={20} c="green" />
      <Rect x={16} y={8} w={4} h={4} c="ink" />
      <Rect x={28} y={8} w={4} h={4} c="ink" />
      <Rect x={20} y={16} w={8} h={4} c="ink" />
    </>
  ),
  down: (
    <>
      <Rect x={12} y={4} w={24} h={20} c="orange" />
      <Rect x={16} y={8} w={4} h={4} c="ink" />
      <Rect x={28} y={8} w={4} h={4} c="ink" />
      <Rect x={20} y={16} w={8} h={4} c="ink" />
      <Rect x={16} y={20} w={4} h={4} c="ink" />
      <Rect x={28} y={20} w={4} h={4} c="ink" />
    </>
  ),
  off: (
    <>
      <Rect x={12} y={4} w={24} h={20} c="plum" />
      <Rect x={12} y={8} w={8} h={4} c="cream" />
      <Rect x={28} y={8} w={8} h={4} c="cream" />
    </>
  ),
};

export function DeviceSprite({ kind, face, className }: { kind: SpriteKind; face?: keyof typeof FACES; className?: string }) {
  return (
    <svg width="48" height="36" viewBox="0 0 48 36" shapeRendering="crispEdges" aria-hidden="true" data-face={face} className={className} style={{ flex: 'none' }}>
      {DRAWINGS[kind]}
      {kind === 'pc' && face ? FACES[face] : null}
    </svg>
  );
}
