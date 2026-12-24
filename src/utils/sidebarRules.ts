/** Enter and Space press a focused button. */
export const isActivationKey = (key: string): boolean => key === 'Enter' || key === ' ';

/** On a narrow screen the open sidebar would cover the whole canvas. */
export const startsCollapsed = (width: number): boolean => width < 768;
