import { describe, expect, it } from 'vitest';
import { escapeTarget } from '../hooks/useEscapeClose';

describe('Escape', () => {
  const all = ['console', 'inspector', 'panel'] as const;

  it('closes what holds the focus and nothing else', () => {
    expect(escapeTarget('console', all)).toBe('console');
    expect(escapeTarget('inspector', all)).toBe('inspector');
  });

  it('closes the panel first when the focus is elsewhere', () => {
    expect(escapeTarget(undefined, all)).toBe('panel');
    expect(escapeTarget(undefined, ['console', 'inspector'])).toBe('inspector');
    expect(escapeTarget(undefined, ['console'])).toBe('console');
    expect(escapeTarget(undefined, [])).toBeUndefined();
  });
});
