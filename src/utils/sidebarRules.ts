/** Enter and Space press a focused button. */
export const isActivationKey = (key: string): boolean => key === 'Enter' || key === ' ';

/** On a narrow screen the open sidebar would cover the whole canvas. */
export const startsCollapsed = (width: number): boolean => width < 768;

/** On a phone the tool dock starts folded and grows upwards, so the map keeps the whole width. */
export const foldsToBottom = (width: number): boolean => width < 768;

/** An icon of the closed sidebar opens its category; it never closes one. */
export const openCategory = <T extends Record<string, boolean>>(open: T, id: string): T => ({ ...open, [id]: true });

/**
 * The tool dock takes its own row under the map. Floating it over the canvas hid
 * the devices, and clicks meant for their ports landed on it.
 */
export const SIDEBAR_FRAME = 'relative shrink-0 w-full';

/** On a phone the dock is the same row; folded it is a bar of icons. */
export const SIDEBAR_FRAME_PHONE = 'relative shrink-0 w-full mx-0 my-0';
