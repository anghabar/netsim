import { describe, expect, it } from 'vitest';
import { isActivationKey, openCategory, SIDEBAR_FRAME, startsCollapsed } from '../utils/sidebarRules';

describe('sidebar', () => {
  it('adds a device with Enter or Space', () => {
    expect(['Enter', ' ', 'Tab'].map(isActivationKey)).toEqual([true, true, false]);
  });

  it('keeps a category open when its icon is pressed', () => {
    expect(openCategory({ routers: true }, 'routers')).toEqual({ routers: true });
  });

  it('does not float over the canvas', () => {
    expect(SIDEBAR_FRAME.split(' ')).not.toContain('fixed');
    expect(SIDEBAR_FRAME.split(' ')).not.toContain('absolute');
  });

  it('starts closed on a phone', () => {
    expect([390, 1024].map(startsCollapsed)).toEqual([true, false]);
  });
});
