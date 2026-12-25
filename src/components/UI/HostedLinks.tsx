import { cn } from '../../utils/cn';

/**
 * The links of a hosted copy: where its source code is, its licence and its site. The build that
 * publishes a copy sets VITE_SOURCE_URL and, if it has them, VITE_LICENSE_URL and VITE_SITE_URL.
 * The licence (AGPL, section 13) asks that the people who use a copy over a network can find
 * the source of the version they are using. A build without the address shows nothing.
 */
export function HostedLinks({ className }: { className?: string }) {
  const source = import.meta.env.VITE_SOURCE_URL;
  if (!source) return null;
  const links = [
    { href: import.meta.env.VITE_SITE_URL, label: 'About' },
    { href: source, label: 'Source code (AGPL-3.0)' },
    { href: import.meta.env.VITE_LICENSE_URL, label: 'Licence' },
  ];
  return (
    <p data-hosted-links className={cn('flex flex-wrap gap-x-3 text-[12px] leading-5 text-dim', className)}>
      {links.map(({ href, label }) => href && (
        <a key={label} href={href} target="_blank" rel="noreferrer" className="underline">
          {label}
        </a>
      ))}
    </p>
  );
}
