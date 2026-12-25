import { describe, expect, it } from 'vitest';
import { applySelection } from '../utils/selection';

describe('the selected devices', () => {
  it('follows what the map reports and nothing else', () => {
    const none: ReadonlySet<string> = new Set();
    const one = applySelection(none, [{ type: 'select', id: 'a', selected: true }]);
    expect([...one]).toEqual(['a']);
    expect(applySelection(one, [{ type: 'position', id: 'a' }])).toBe(one);
    expect([...applySelection(one, [{ type: 'select', id: 'a', selected: false }])]).toEqual([]);
  });
});
