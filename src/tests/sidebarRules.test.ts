import { describe, expect, it } from 'vitest';
import { isActivationKey, startsCollapsed } from '../utils/sidebarRules';

describe('sidebar', () => {
  it('adds a device with Enter or Space', () => {
    expect(['Enter', ' ', 'Tab'].map(isActivationKey)).toEqual([true, true, false]);
  });

  it('starts closed on a phone', () => {
    expect([390, 1024].map(startsCollapsed)).toEqual([true, false]);
  });
});
