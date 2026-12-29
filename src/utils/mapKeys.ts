/** True for a control that takes typed keys: a text field, a select or editable text. */
export function isTextEntry(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  if (!element) return false;
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName) || element.isContentEditable;
}

const CONSOLE = '[data-console]';

const inConsole = (target: EventTarget | null): boolean =>
  Boolean((target as Element | null)?.closest?.(CONSOLE));

/**
 * Whether Ctrl+Z and Ctrl+Y may change the map: not from a field, not from the console,
 * not behind a dialog and not while the console covers the map. `pressed` is the last
 * place the pointer went down, which counts while the focus is on the body.
 */
export function mapHistoryKeysAllowed(target: EventTarget | null, pressed: EventTarget | null): boolean {
  const focused = document.activeElement;
  if (isTextEntry(target) || isTextEntry(focused)) return false;
  if (document.querySelector('[aria-modal="true"]')) return false;
  const panel = document.querySelector(CONSOLE);
  if (!panel) return true;
  if (inConsole(target) || inConsole(focused)) return false;
  if (focused === document.body && inConsole(pressed)) return false;
  return panel.getBoundingClientRect().width < window.innerWidth;
}
