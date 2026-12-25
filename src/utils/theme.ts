/** Day or night. A choice made with the button is kept; before that the page follows the system. */
export type Theme = 'light' | 'dark';

export const THEME_KEY = 'netsim-theme';

/** The part of `Storage` that is used; a browser may refuse it. */
export type ThemeStore = Pick<Storage, 'getItem' | 'setItem'>;

export function storedTheme(store: () => ThemeStore): Theme | null {
  try {
    const value = store().getItem(THEME_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

/** The theme on screen: the kept choice, or the one of the system. */
export const currentTheme = (chosen: Theme | null, systemDark: boolean): Theme => chosen ?? (systemDark ? 'dark' : 'light');

export const otherTheme = (theme: Theme): Theme => (theme === 'dark' ? 'light' : 'dark');

/** Marks the page with a kept choice. Without one the stylesheet follows the system by itself. */
export function applyTheme(root: { setAttribute(name: string, value: string): void }, theme: Theme | null): void {
  if (theme !== null) root.setAttribute('data-theme', theme);
}

export function keepTheme(store: () => ThemeStore, theme: Theme): void {
  try {
    store().setItem(THEME_KEY, theme);
  } catch {
    // Without storage the choice lasts until the page is closed.
  }
}
