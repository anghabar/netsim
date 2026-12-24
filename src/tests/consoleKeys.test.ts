import { describe, expect, it } from 'vitest';
import { enterTakesSuggestion, recallHistory } from '../utils/consoleKeys';

describe('console keys', () => {
  it('runs a typed command on the first Enter even with suggestions open', () => {
    expect(enterTakesSuggestion(true, false)).toBe(false);
    expect(enterTakesSuggestion(true, true)).toBe(true);
  });

  it('walks back and forth through earlier commands', () => {
    const history = ['system-view', 'vlan batch 10'];
    const last = recallHistory(history, null, -1);
    expect(last).toEqual({ index: 1, line: 'vlan batch 10' });
    expect(recallHistory(history, last.index, -1)).toEqual({ index: 0, line: 'system-view' });
    expect(recallHistory(history, 0, -1)).toEqual({ index: 0, line: 'system-view' });
    expect(recallHistory(history, 1, 1)).toEqual({ index: null, line: '' });
  });
});
