/** Line drawings of the devices, 1.5 px: one silhouette for each kind, in the colour of the text around it. */
export type SpriteKind = 'router' | 'switch' | 'pc' | 'ap' | 'phone' | 'module';

const DRAWINGS: Record<SpriteKind, React.ReactNode> = {
  router: (
    <>
      <circle cx="24" cy="18" r="15" />
      <path d="M13 18h8M18 15l3 3-3 3M35 18h-8M30 15l-3 3 3 3M24 7v7M21 10l3-3 3 3M24 29v-7M21 26l3 3 3-3" />
    </>
  ),
  switch: (
    <>
      <rect x="3" y="10" width="42" height="16" rx="2" />
      <path d="M8 16h4v4H8zM16 16h4v4h-4zM24 16h4v4h-4zM32 16h4v4h-4z" />
      <path d="M40 16v4" />
    </>
  ),
  pc: (
    <>
      <rect x="8" y="3" width="32" height="23" rx="2" />
      <path d="M24 26v6M15 33h18" />
    </>
  ),
  ap: (
    <>
      <rect x="8" y="24" width="32" height="8" rx="4" />
      <path d="M16 18a11 11 0 0 1 16 0M11 12a18 18 0 0 1 26 0" />
      <path d="M22 28h4" />
    </>
  ),
  phone: (
    <>
      <rect x="6" y="4" width="10" height="28" rx="4" />
      <rect x="20" y="8" width="22" height="24" rx="2" />
      <path d="M24 12h14v7H24zM25 24h2M30 24h2M35 24h2M25 28h2M30 28h2M35 28h2" />
    </>
  ),
  module: (
    <>
      <rect x="6" y="12" width="34" height="12" rx="1" />
      <path d="M40 15h4v6h-4M11 18h18" />
    </>
  ),
};

/** A PC shows how its link is on its screen: a filled dot when it works, a cross when it does not. */
const MARKS = {
  up: <circle cx="24" cy="14.5" r="4" fill="var(--ok)" stroke="none" />,
  down: <path d="M20 10.5l8 8M28 10.5l-8 8" stroke="var(--bad)" strokeWidth="2" />,
  off: null,
};

export function DeviceSprite({ kind, face, className }: { kind: SpriteKind; face?: keyof typeof MARKS; className?: string }) {
  return (
    <svg
      width="48"
      height="36"
      viewBox="0 0 48 36"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-face={face}
      className={className}
      style={{ flex: 'none' }}
    >
      {DRAWINGS[kind]}
      {kind === 'pc' && face ? MARKS[face] : null}
    </svg>
  );
}
