import { describe, expect, it } from 'vitest';
import { canvasKeyTarget, enterOpensConsole, escapeClosesExam, handleCanvasKeyDown, nextDevice } from '../utils/canvasKeys';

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

  it('ArrowRight prefers the device on the same row over a nearer one far below', () => {
    const row = [
      { id: 'sw1', x: 0, y: 0 },
      { id: 'sw2', x: 200, y: 0 },
      { id: 'pc1', x: 20, y: 600 },
    ];
    expect(nextDevice(row, 'sw1', 'ArrowRight')).toBe('sw2');
  });

  it('ArrowDown prefers the device in the same column over a nearer one far across', () => {
    const column = [
      { id: 'sw1', x: 0, y: 0 },
      { id: 'pc1', x: 0, y: 200 },
      { id: 'far', x: 800, y: 20 },
    ];
    expect(nextDevice(column, 'sw1', 'ArrowDown')).toBe('pc1');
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

const nodes = devices.map((device) => ({ id: device.id, position: { x: device.x, y: device.y } }));

function fakeTarget(kind: 'outside' | 'pane' | 'card', id: string | null = null, selected = false) {
  const card = {
    closest(selector: string) {
      return selector.includes('react-flow__node') ? card : null;
    },
    classList: { contains: (name: string) => selected && name === 'selected' },
    getAttribute: (name: string) => (name === 'data-id' ? id : null),
  };
  const pane = {
    closest(selector: string) {
      return selector.includes('react-flow__pane') ? pane : null;
    },
  };
  const outside = {
    closest() {
      return null;
    },
    tagName: 'BUTTON',
  };
  if (kind === 'card') return card;
  if (kind === 'pane') return pane;
  return outside;
}

function fakeEvent(key: string, target: ReturnType<typeof fakeTarget>) {
  return {
    key,
    target: target as unknown as EventTarget,
    defaultPrevented: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    repeat: false,
    prevented: false,
    stopped: false,
    preventDefault() {
      this.prevented = true;
    },
    stopPropagation() {
      this.stopped = true;
    },
  };
}

describe('canvas key listener', () => {
  it('leaves an arrow key alone when the focus is outside the map', () => {
    const event = fakeEvent('ArrowDown', fakeTarget('outside'));
    const picked: string[] = [];
    handleCanvasKeyDown(event, nodes, (id) => picked.push(id), () => undefined, () => undefined, false);
    expect(event.prevented).toBe(false);
    expect(event.stopped).toBe(false);
    expect(picked).toEqual([]);
  });

  it('moves the focus to the next card when an unselected card has the focus', () => {
    const event = fakeEvent('ArrowRight', fakeTarget('card', 'sw1', false));
    const picked: string[] = [];
    handleCanvasKeyDown(event, nodes, (id) => picked.push(id), () => undefined, () => undefined, false);
    expect(event.prevented).toBe(true);
    expect(picked).toEqual(['sw2']);
  });

  it('leaves the arrow keys to a selected card so the card can move', () => {
    const event = fakeEvent('ArrowRight', fakeTarget('card', 'sw1', true));
    const picked: string[] = [];
    handleCanvasKeyDown(event, nodes, (id) => picked.push(id), () => undefined, () => undefined, false);
    expect(event.prevented).toBe(false);
    expect(event.stopped).toBe(false);
    expect(picked).toEqual([]);
  });

  it('moves the focus from the map pane to a device', () => {
    const event = fakeEvent('ArrowRight', fakeTarget('pane'));
    const picked: string[] = [];
    handleCanvasKeyDown(event, nodes, (id) => picked.push(id), () => undefined, () => undefined, false);
    expect(picked).toEqual(['sw1']);
  });

  it('leaves the arrow keys to a box selection so the group can move', () => {
    const pane = {
      closest(selector: string) {
        return selector.includes('react-flow__pane') ? pane : null;
      },
    };
    const selection = {
      closest(selector: string) {
        if (selector.includes('react-flow__nodesselection')) return selection;
        if (selector.includes('react-flow__pane')) return pane;
        return null;
      },
      classList: { contains: () => false },
    };
    const event = fakeEvent('ArrowRight', selection as unknown as ReturnType<typeof fakeTarget>);
    const picked: string[] = [];
    handleCanvasKeyDown(event, nodes, (id) => picked.push(id), () => undefined, () => undefined, false);
    expect(event.prevented).toBe(false);
    expect(event.stopped).toBe(false);
    expect(picked).toEqual([]);
    expect(canvasKeyTarget(selection as unknown as EventTarget).kind).toBe('selection');
  });
});
