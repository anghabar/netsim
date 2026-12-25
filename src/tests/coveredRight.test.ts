import { describe, expect, it } from 'vitest';
import { coveredRight } from '../utils/panelSide';

describe('what a tool panel covers on the right', () => {
  it('is its width while it is open on that side', () => {
    expect(coveredRight(true, 0, 1440)).toBe(380);
    expect(coveredRight(true, 0, 768)).toBe(380);
    expect(coveredRight(true, 0, 390)).toBe(390);
  });

  it('is nothing while it is shut, or on the left beside an open console', () => {
    expect(coveredRight(false, 0, 1440)).toBe(0);
    expect(coveredRight(true, 1, 1440)).toBe(0);
  });
});
