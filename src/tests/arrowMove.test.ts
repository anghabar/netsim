import { describe, expect, it } from 'vitest';
import { createArrowMove } from '../utils/arrowMove';

function recorder() {
  const log: string[] = [];
  const move = createArrowMove(
    (ids) => log.push(`begin ${ids.join(',')}`),
    () => log.push('end'),
  );
  return { log, move };
}

describe('a held arrow key moves the map once', () => {
  it('is one move from the first press to the release, repeats included', () => {
    const { log, move } = recorder();
    move.press(['a', 'b']);
    move.press(['a', 'b']);
    move.press(['a', 'b']);
    expect(log).toEqual(['begin a,b']);
    move.release();
    expect(log).toEqual(['begin a,b', 'end']);
  });

  it('ends the move at once when the window loses focus, without waiting for the key', () => {
    const { log, move } = recorder();
    move.press(['a']);
    move.blur();
    expect(log).toEqual(['begin a', 'end']);
    move.release();
    expect(log).toEqual(['begin a', 'end']);
    move.press(['a']);
    move.release();
    expect(log).toEqual(['begin a', 'end', 'begin a', 'end']);
  });

  it('does nothing without a selection or without a move in progress', () => {
    const { log, move } = recorder();
    move.press([]);
    move.blur();
    move.release();
    expect(log).toEqual([]);
  });
});
