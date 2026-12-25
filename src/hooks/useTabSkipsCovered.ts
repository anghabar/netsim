import { useEffect } from 'react';
import { isCovered } from '../utils/covered';

const FOCUSABLE = '.react-flow__node, .react-flow__edge, .react-flow__node button, .react-flow__node [tabindex]';

/**
 * A device, port or cable that lies under a panel does not take the Tab focus. The check
 * runs on each press of Tab, before the focus moves, so it follows the map and the panels.
 */
export function useTabSkipsCovered(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      document.querySelectorAll<HTMLElement>('[data-tab-was]').forEach((element) => {
        const was = element.dataset.tabWas;
        if (was) element.setAttribute('tabindex', was);
        else element.removeAttribute('tabindex');
        delete element.dataset.tabWas;
      });
      const panels = [...document.querySelectorAll('[data-map-panel]')].map((panel) => panel.getBoundingClientRect());
      if (panels.length === 0) return;
      document.querySelectorAll<HTMLElement>(FOCUSABLE).forEach((element) => {
        if (!isCovered(element.getBoundingClientRect(), panels)) return;
        element.dataset.tabWas = element.getAttribute('tabindex') ?? '';
        element.setAttribute('tabindex', '-1');
      });
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);
}
