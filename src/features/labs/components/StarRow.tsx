import { PixelIcon } from '../../../components/UI/PixelIcon';

interface StarRowProps {
  count: number;
  size?: number;
}

export function StarRow({ count, size = 12 }: StarRowProps) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${count} of 3 stars`}>
      {[0, 1, 2].map((index) => (
        // An earned star is solid and coloured, a missing one is a small square: two shapes.
        <PixelIcon key={index} name={index < count ? 'star' : 'box'} size={size} className={index < count ? 'text-orange' : 'text-mauve'} />
      ))}
    </span>
  );
}
