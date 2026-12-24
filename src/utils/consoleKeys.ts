/** Keyboard rules of the console input, kept apart so they can be tested. */

/**
 * The line to show after ArrowUp (-1) or ArrowDown (+1). `index` is the
 * position in the history, or null while a new line is being typed.
 */
export function recallHistory(
  history: readonly string[],
  index: number | null,
  step: -1 | 1,
): { index: number | null; line: string } {
  const from = index ?? history.length;
  const next = Math.max(0, from + step);
  if (next >= history.length) return { index: null, line: '' };
  return { index: next, line: history[next] };
}

/**
 * Enter takes the highlighted suggestion only after it was picked with the
 * arrows. Otherwise Enter runs what was typed, as a terminal does.
 */
export const enterTakesSuggestion = (dropdownOpen: boolean, picked: boolean): boolean => dropdownOpen && picked;
