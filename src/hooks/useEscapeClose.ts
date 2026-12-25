import { useEffect } from 'react';

/** Where the focus is decides what Escape closes first. */
export type EscapeArea = 'panel' | 'inspector' | 'console';

const AREAS: Record<EscapeArea, string> = {
  panel: '[data-tool-panel]',
  inspector: '[data-inspector]',
  console: '[data-console]',
};
/** Without the focus in any of them: the panel first, then the inspector, then the console. */
const ORDER: EscapeArea[] = ['panel', 'inspector', 'console'];

/** The one area a press of Escape closes, given where the focus is and what is open. */
export function escapeTarget(
  focused: EscapeArea | undefined,
  open: readonly EscapeArea[],
): EscapeArea | undefined {
  return focused ?? ORDER.find((name) => open.includes(name));
}

/**
 * Escape closes `area` while it is `open`. A dialog, a menu, a list of suggestions or a
 * filled search box take the key first.
 */
export function useEscapeClose(area: EscapeArea, open: boolean, close: () => void): void {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (document.querySelector('[aria-modal="true"], [role="menu"]')) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target instanceof HTMLInputElement && target.type === 'search' && target.value !== '') return;
      const focused = ORDER.find((name) => target?.closest(AREAS[name]));
      const first = escapeTarget(focused, ORDER.filter((name) => document.querySelector(AREAS[name]))) ?? area;
      if (first !== area) return;
      event.preventDefault();
      close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [area, open, close]);
}
