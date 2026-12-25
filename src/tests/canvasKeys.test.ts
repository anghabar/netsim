import { describe, expect, it } from 'vitest';
import { enterOpensConsole, escapeClosesExam, nextDevice } from '../utils/canvasKeys';

const devices = [
  { id: 'sw1', x: 0, y: 0 },
  { id: 'sw2', x: 200, y: 0 },
  { id: 'pc1', x: 0, y: 160 },
  { id: 'pc2', x: 200, y: 160 },
];

describe('canvas keys', () => {
  it('ArrowRight moves to the device on the right', () => {
    expect(nextDevice(devices, 'sw1', 'ArrowRight')).toBe('sw2');
  });

  it('ArrowLeft moves to the device on the left', () => {
    expect(nextDevice(devices, 'sw2', 'ArrowLeft')).toBe('sw1');
  });

  it('ArrowDown moves to the device below', () => {
    expect(nextDevice(devices, 'sw1', 'ArrowDown')).toBe('pc1');
  });

  it('ArrowUp moves to the device above', () => {
    expect(nextDevice(devices, 'pc2', 'ArrowUp')).toBe('sw2');
  });

  it('an arrow with no device that way stays on the same device', () => {
    expect(nextDevice(devices, 'sw2', 'ArrowRight')).toBe('sw2');
  });

  it('the first arrow focuses the top-left device when none is focused', () => {
    expect(nextDevice(devices, null, 'ArrowRight')).toBe('sw1');
  });

  it('Enter on a device card opens its console', () => {
    expect(enterOpensConsole('Enter', true)).toBe(true);
    expect(enterOpensConsole('Enter', false)).toBe(false);
    expect(enterOpensConsole(' ', true)).toBe(false);
  });

  it('Escape closes the exam result and leaves it alone when it is shut', () => {
    expect(escapeClosesExam('Escape', true)).toBe(true);
    expect(escapeClosesExam('Escape', false)).toBe(false);
    expect(escapeClosesExam('Enter', true)).toBe(false);
  });
});
