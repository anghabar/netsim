import { describe, expect, it } from 'vitest';
import { nextInCycle } from '../../../features/share-link/domain/focusCycle';

describe('focus inside the share dialog', () => {
  it('wraps in both directions and comes back from outside', () => {
    expect([0, 1, 2].map((i) => nextInCycle(i, 3, false))).toEqual([1, 2, 0]);
    expect([0, 1, 2].map((i) => nextInCycle(i, 3, true))).toEqual([2, 0, 1]);
    expect(nextInCycle(-1, 3, false)).toBe(0);
    expect(nextInCycle(-1, 3, true)).toBe(2);
  });
});
