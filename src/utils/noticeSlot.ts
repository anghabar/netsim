export const NOTICE_SLOT_ID = 'notice-slot';

/** Where notices are drawn: on a phone in the slot of the bottom bar, unless a dialog covers the page. */
export function noticeSlot(): HTMLElement | null {
  if (window.innerWidth >= 640 || document.querySelector('[aria-modal="true"]')) return null;
  return document.getElementById(NOTICE_SLOT_ID);
}
