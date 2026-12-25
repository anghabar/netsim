/** Small signs drawn with squares on a 7 x 7 grid, so that they do not depend on the fonts of the computer. */
const PATHS = {
  close: 'M0 0h2v1h1v1h1v-1h1v-1h2v2h-1v1h-1v1h1v1h1v2h-2v-1h-1v-1h-1v1h-1v1h-2v-2h1v-1h1v-1h-1v-1h-1z',
  plus: 'M2 0h3v2h2v3h-2v2h-3v-2h-2v-3h2z',
  check: 'M0 3h1v1h1v1h1v-1h1v-1h1v-1h1v-1h1v2h-1v1h-1v1h-1v1h-2v-1h-1v-1h-1z',
  left: 'M4 0h2v1h-1v1h-1v1h-1v1h1v1h1v1h1v1h-2v-1h-1v-1h-1v-1h-1v-1h1v-1h1v-1h1z',
  right: 'M1 0h2v1h1v1h1v1h1v1h-1v1h-1v1h-1v1h-2v-1h1v-1h1v-1h1v-1h-1v-1h-1v-1h-1z',
  down: 'M0 2h1v1h1v1h1v1h1v-1h1v-1h1v-1h1v1h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1z',
  up: 'M3 1h1v1h1v1h1v1h1v1h-1v-1h-1v-1h-1v-1h-1v1h-1v1h-1v1h-1v-1h1v-1h1v-1h1z',
  star: 'M3 0h1v2h-1zM0 2h7v1h-7zM1 3h5v1h-5zM2 4h3v1h-3zM1 5h2v1h-2zM4 5h2v1h-2zM1 6h1v1h-1zM5 6h1v1h-1z',
  play: 'M1 0h2v1h1v1h1v1h1v1h-1v1h-1v1h-1v1h-2z',
  minus: 'M0 3h7v2h-7z',
  square: 'M0 0h7v7h-7zM1 2v4h5v-4z',
  box: 'M0 0h7v7h-7zM1 1v5h5v-5z',
  fill: 'M1 1h5v5h-5z',
  trash: 'M2 0h3v1h2v1h-7v-1h2zM1 3h5v4h-5zM2 4v2h1v-2zM4 4v2h1v-2z',
  copy: 'M0 0h5v1h-4v4h-1zM2 2h5v5h-5zM3 3v3h3v-3z',
  download: 'M3 0h1v3h2v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h2zM0 6h7v1h-7z',
  grow: 'M0 0h3v1h-2v2h-1zM4 0h3v3h-1v-2h-2zM0 4h1v2h2v1h-3zM6 4h1v3h-3v-1h2z',
  gear: 'M3 0h1v1h2v2h1v1h-1v2h-2v1h-1v-1h-2v-2h-1v-1h1v-2h2zM3 3v1h1v-1z',
  keys: 'M0 1h7v5h-7zM1 2v1h1v-1zM3 2v1h1v-1zM5 2v1h1v-1zM2 4v1h3v-1z',
  wrench: 'M4 0h2v1h-1v1h1v-1h1v2h-1v1h-2v1h-1v1h-1v1h-2v-2h1v-1h1v-1h1v-2h1z',
  map: 'M0 1h2v-1h2v1h1v-1h2v6h-2v1h-1v-1h-2v1h-2zM2 1v4h1v-4zM4 2v4h1v-4z',
  rack: 'M0 0h7v3h-7zM1 1v1h1v-1zM0 4h7v3h-7zM1 5v1h1v-1z',
  cap: 'M3 0h1v1h2v1h1v1h-1v1h-2v1h-1v-1h-2v-1h-1v-1h1v-1h2zM1 5h1v1h1v1h1v-1h1v-1h1v1h-1v1h-3v-1h-1z',
  zap: 'M3 0h3v1h-1v1h-1v1h2v1h-1v1h-1v1h-1v1h-1v-1h1v-2h-2v-1h1v-1h1z',
  sun: 'M3 0h1v1h-1zM1 1h1v1h-1zM5 1h1v1h-1zM2 2h3v3h-3zM0 3h1v1h-1zM6 3h1v1h-1zM1 5h1v1h-1zM5 5h1v1h-1zM3 6h1v1h-1z',
  terminal: 'M0 0h7v7h-7zM1 2v1h1v1h-1v1h1v-1h1v-1h-1v-1zM4 4v1h2v-1z',
  warning: 'M3 0h1v1h1v2h1v2h1v2h-7v-2h1v-2h1v-2h1zM3 2v2h1v-2zM3 5v1h1v-1z',
  clock: 'M2 0h3v1h1v1h1v3h-1v1h-1v1h-3v-1h-1v-1h-1v-3h1v-1h1zM3 2v3h2v-1h-1v-2z',
  trophy: 'M1 0h5v1h1v2h-1v1h-1v1h-1v1h1v1h-3v-1h1v-1h-1v-1h-1v-1h-1v-2h1z',
  info: 'M3 0h1v2h-1zM2 3h2v3h1v1h-3v-1h1v-2h-1z',
} as const;

export type PixelIconName = keyof typeof PATHS;

interface PixelIconProps {
  name: PixelIconName;
  /** Width and height in pixels; 14 is two screen pixels for each square. */
  size?: number;
  className?: string;
  /** Read aloud instead of hiding the sign. */
  label?: string;
}

export function PixelIcon({ name, size = 14, className, label }: PixelIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 7 7"
      shapeRendering="crispEdges"
      className={className}
      style={{ flex: 'none' }}
      {...(label === undefined ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label })}
    >
      <path fill="currentColor" fillRule="evenodd" d={PATHS[name]} />
    </svg>
  );
}
