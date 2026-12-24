/** Enter and Space press a focused button. */
export const isActivationKey = (key: string): boolean => key === 'Enter' || key === ' ';

/** On a narrow screen the open sidebar would cover the whole canvas. */
export const startsCollapsed = (width: number): boolean => width < 768;

/** An icon of the closed sidebar opens its category; it never closes one. */
export const openCategory = <T extends Record<string, boolean>>(open: T, id: string): T => ({ ...open, [id]: true });

/**
 * The sidebar takes its own column. Floating it over the canvas hid the devices
 * on the left, and clicks meant for their ports landed on the sidebar.
 */
export const SIDEBAR_FRAME = 'relative shrink-0 my-4 ml-4';
