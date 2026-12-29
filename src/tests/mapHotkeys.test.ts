import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Hotkeys from '../components/Hotkeys';
import { useNetworkStore } from '../store/useNetworkStore';

const flow = vi.hoisted(() => ({ selected: [] as string[], cleanups: [] as Array<() => void> }));

// The component is called for real; only React's effect and the map instance are stood in for.
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useEffect: (effect: () => void | (() => void)) => {
    const cleanup = effect();
    if (cleanup) flow.cleanups.push(cleanup);
  },
}));
vi.mock('reactflow', () => ({
  useReactFlow: () => ({ getNodes: () => flow.selected.map((id) => ({ id, selected: true })) }),
}));

interface FakeElement {
  tagName: string;
  isContentEditable: boolean;
  inside: string[];
  closest: (selector: string) => FakeElement | null;
  getBoundingClientRect: () => { width: number };
}

function element(tagName: string, inside: string[] = [], width = 600): FakeElement {
  const made: FakeElement = {
    tagName,
    isContentEditable: false,
    inside,
    closest: (selector) => (inside.includes(selector) ? made : null),
    getBoundingClientRect: () => ({ width }),
  };
  return made;
}

type Listener = { type: string; run: (event: unknown) => void; capture: boolean };

let listeners: Listener[] = [];
let modal: FakeElement | null = null;
let consolePanel: FakeElement | null = null;
const body = element('BODY');

const send = (type: string, event: object, capture: boolean) => {
  for (const listener of listeners.filter((item) => item.type === type && item.capture === capture)) listener.run(event);
};

/** The order of the DOM: capture on the window, then React's own handler, then bubbling on the window. */
const press = (key: string, target: FakeElement, more: object = {}, react: () => void = () => {}) => {
  const event = { key, target, ctrlKey: false, metaKey: false, shiftKey: false, preventDefault: vi.fn(), ...more };
  send('keydown', event, true);
  react();
  send('keydown', event, false);
  return event;
};

const state = () => useNetworkStore.getState();
const position = () => state().devices[0]?.position;

beforeEach(() => {
  listeners = [];
  modal = null;
  consolePanel = null;
  vi.stubGlobal('window', {
    innerWidth: 1280,
    addEventListener: (type: string, run: Listener['run'], capture?: boolean) =>
      listeners.push({ type, run, capture: capture === true }),
    removeEventListener: () => {},
  });
  vi.stubGlobal('document', {
    body,
    activeElement: body,
    querySelector: (selector: string) =>
      selector === '[aria-modal="true"]' ? modal : selector === '[data-console]' ? consolePanel : null,
  });
  useNetworkStore.setState({ devices: [], cables: [] });
  state().clearMapHistory();
  const device = state().addDevice('PC', { x: 100, y: 100 });
  flow.selected = [device.id];
  Hotkeys({ onAddSwitch: () => {} });
});

afterEach(() => {
  flow.cleanups.splice(0).forEach((cleanup) => cleanup());
  vi.unstubAllGlobals();
});

describe('a held arrow key on the map', () => {
  it('is one undo step, back to the exact starting place', () => {
    const card = element('DIV');
    for (let repeat = 0; repeat < 6; repeat += 1) {
      press('ArrowRight', card, {}, () =>
        state().updateDevicePosition(state().devices[0].id, { x: position().x + 5, y: position().y }),
      );
    }
    send('keyup', { key: 'ArrowRight' }, false);
    send('keyup', { key: 'ArrowRight' }, true);
    expect(position()).toEqual({ x: 130, y: 100 });
    state().undoMap();
    expect(position()).toEqual({ x: 100, y: 100 });
  });
});

describe('Ctrl+Z and Ctrl+Y', () => {
  const undo = (target: FakeElement) => press('z', target, { ctrlKey: true });
  const redo = (target: FakeElement) => press('y', target, { ctrlKey: true });
  const pointer = (target: FakeElement) => send('pointerdown', { target }, true);

  it.each([
    ['the page body', body],
    ['the map', element('DIV')],
    ['a card', element('DIV')],
    ['a button outside the console', element('BUTTON')],
  ])('act with the focus on %s', (_name, target) => {
    expect(undo(target).preventDefault).toHaveBeenCalled();
    expect(state().devices).toHaveLength(0);
    redo(target);
    expect(state().devices).toHaveLength(1);
  });

  const left = (target: FakeElement) => {
    expect(undo(target).preventDefault).not.toHaveBeenCalled();
    expect(state().devices).toHaveLength(1);
    state().undoMap();
    expect(redo(target).preventDefault).not.toHaveBeenCalled();
    expect(state().devices).toHaveLength(0);
  };

  it.each(['INPUT', 'TEXTAREA', 'SELECT'])('leave the map alone in a %s', (tag) => left(element(tag)));

  it('leave the map alone in editable text', () => {
    left({ ...element('DIV'), isContentEditable: true });
  });

  it.each(['BUTTON', 'DIV'])('leave the map alone on a %s of the console', (tag) => {
    consolePanel = element('DIV', ['[data-console]']);
    left(element(tag, ['[data-console]']));
  });

  it('leave the map alone after a press on console text, which leaves the focus on the body', () => {
    consolePanel = element('DIV', ['[data-console]']);
    pointer(element('DIV', ['[data-console]']));
    left(body);
  });

  it('act again after a press on the map', () => {
    consolePanel = element('DIV', ['[data-console]']);
    pointer(element('DIV', ['[data-console]']));
    pointer(element('DIV'));
    undo(body);
    expect(state().devices).toHaveLength(0);
  });

  it('leave the map alone while the console covers it', () => {
    consolePanel = element('DIV', ['[data-console]'], 1280);
    left(body);
  });

  it('leave the map alone behind an open dialog', () => {
    modal = element('DIV');
    left(element('BUTTON'));
  });
});
