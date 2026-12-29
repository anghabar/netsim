import { NAME_PX, type PlacedLabel } from '../../utils/topology/cableNames';

/** The placed names, and for each blocked port its barred circle and framed tag. */
export function CableNameTags({ placed, zoom }: { placed: readonly PlacedLabel[]; zoom: number }) {
  return (
    <>
      {placed.map(({ key, left, top, width, height, text, mark }) => (
        <span
          key={key}
          className={mark ? 'net-cable-name net-stp-tag' : 'net-cable-name'}
          aria-hidden={mark ? true : undefined}
          style={{
            transform: `translate(${left}px, ${top}px)`,
            fontSize: NAME_PX / zoom,
            width,
            height,
            borderWidth: mark ? 1 / zoom : undefined,
          }}
        >
          {text}
        </span>
      ))}
      {placed.map(({ key, mark }) => mark && (
        <svg
          key={`${key}:mark`}
          className="net-stp-mark"
          aria-hidden="true"
          viewBox="-6 -6 12 12"
          width={mark.size}
          height={mark.size}
          style={{ transform: `translate(${mark.x - mark.size / 2}px, ${mark.y - mark.size / 2}px)` }}
        >
          <circle r="5" />
          <path d="M -3,0 H 3" />
        </svg>
      ))}
    </>
  );
}
