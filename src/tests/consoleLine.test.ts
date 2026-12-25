import { describe, expect, it } from 'vitest';
import { pickedIndex } from '../utils/consoleLine';
import { isPlainKey } from '../utils/plainKey';

const logs = ['one', 'two'];
const picked = { device: 'sw1', index: 1, text: 'two' };

describe('the output line picked on a touch screen', () => {
  it('is kept while the console and the line are the same', () => {
    expect(pickedIndex(picked, 'sw1', logs)).toBe(1);
  });

  it('is dropped for another console, or once the output is cleared', () => {
    expect(pickedIndex(picked, 'sw2', logs)).toBeNull();
    expect(pickedIndex(picked, 'sw1', [])).toBeNull();
    expect(pickedIndex(picked, 'sw1', ['one', 'three'])).toBeNull();
    expect(pickedIndex(null, 'sw1', logs)).toBeNull();
  });
});

describe('the letter that opens the inspector', () => {
  const press = (over: object = {}, target: object = { tagName: 'DIV' }) =>
    ({ key: 'i', ctrlKey: false, metaKey: false, altKey: false, repeat: false, defaultPrevented: false, target, ...over }) as unknown as KeyboardEvent;

  it('works on its own, with or without Shift', () => {
    expect(isPlainKey(press(), 'i')).toBe(true);
    expect(isPlainKey(press({ key: 'I' }), 'i')).toBe(true);
  });

  it('does nothing while typing or with a modifier', () => {
    for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) expect(isPlainKey(press({}, { tagName }), 'i')).toBe(false);
    expect(isPlainKey(press({}, { tagName: 'DIV', isContentEditable: true }), 'i')).toBe(false);
    for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) expect(isPlainKey(press({ [modifier]: true }), 'i')).toBe(false);
  });
});
