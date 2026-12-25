import { describe, expect, it } from 'vitest';
import { foldsToBottom, isActivationKey, openCategory, SIDEBAR_FRAME, SIDEBAR_FRAME_PHONE, startsCollapsed } from '../utils/sidebarRules';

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

  it('folds the side bar to the bottom on a phone and gives the map the whole width', () => {
    expect(foldsToBottom(390)).toBe(true);
    expect(foldsToBottom(768)).toBe(false);
    expect(SIDEBAR_FRAME_PHONE.split(' ')).toContain('w-full');
    expect(SIDEBAR_FRAME_PHONE.split(' ')).not.toContain('w-20');
    expect(SIDEBAR_FRAME_PHONE.split(' ')).not.toContain('fixed');
  });
});
