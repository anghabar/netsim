import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Hotkeys from '../components/Hotkeys';
import { useNetworkStore } from '../store/useNetworkStore';

type Slot = { current?: unknown; deps?: unknown[]; cleanup?: () => void };
const flow = vi.hoisted(() => ({ selected: [] as string[], slots: [] as Slot[], next: 0 }));

// The component is called for real; only React's refs and effects and the map instance are stood in for.
// They follow React's rules: a ref lives across renders, and an effect runs again only when its deps change.
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useRef: (initial: unknown) => (flow.slots[flow.next++] ??= { current: initial }),
  useEffect: (effect: () => void | (() => void), deps?: unknown[]) => {
    const slot = (flow.slots[flow.next++] ??= {});
    const same = deps && slot.deps && deps.length === slot.deps.length && deps.every((dep, i) => Object.is(dep, slot.deps![i]));
    if (same) return;
    slot.cleanup?.();
    slot.deps = deps;
    slot.cleanup = effect() ?? undefined;
  },
}));
// A new object on every render, as nothing promises the same one.
vi.mock('reactflow', () => ({
  useReactFlow: () => ({ getNodes: () => flow.selected.map((id) => ({ id, selected: true })) }),
}));

/** One render of the component, with new function props as the canvas passes them. */
const render = () => {
  flow.next = 0;
  Hotkeys({ onAddSwitch: () => {} });
};
const unmount = () => flow.slots.splice(0).forEach((slot) => slot.cleanup?.());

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
let visibility = 'visible';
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
  const addEventListener = (type: string, run: Listener['run'], capture?: boolean) =>
    listeners.push({ type, run, capture: capture === true });
  const removeEventListener = (type: string, run: Listener['run'], capture?: boolean) => {
    listeners = listeners.filter((item) => item.type !== type || item.run !== run || item.capture !== (capture === true));
  };
  visibility = 'visible';
  vi.stubGlobal('window', { innerWidth: 1280, addEventListener, removeEventListener });
  vi.stubGlobal('document', {
    body,
    addEventListener,
    removeEventListener,
    get visibilityState() {
      return visibility;
    },
    activeElement: body,
    querySelector: (selector: string) =>
      selector === '[aria-modal="true"]' ? modal : selector === '[data-console]' ? consolePanel : null,
  });
  useNetworkStore.setState({ devices: [], cables: [] });
  state().clearMapHistory();
  const device = state().addDevice('PC', { x: 100, y: 100 });
  flow.selected = [device.id];
  render();
});

afterEach(() => {
  unmount();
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

describe('an arrow move while the page renders again', () => {
  const card = element('DIV');
  const nudge = () =>
    press('ArrowRight', card, {}, () => {
      state().updateDevicePosition(state().devices[0].id, { x: position().x + 5, y: position().y });
      render();
    });
  const expectOneStep = (moved: number) => {
    expect(position()).toEqual({ x: 100 + moved, y: 100 });
    state().undoMap();
    expect(position()).toEqual({ x: 100, y: 100 });
    expect(state().devices).toHaveLength(1);
  };

  it.each([1, 6])('is recorded at the release, after %i presses', (presses) => {
    for (let i = 0; i < presses; i += 1) nudge();
    send('keyup', { key: 'ArrowRight' }, false);
    expectOneStep(5 * presses);
  });

  it.each([
    ['the window loses focus', () => send('blur', {}, false)],
    ['the page is hidden', () => {
      visibility = 'hidden';
      send('visibilitychange', {}, false);
    }],
    ['the map is closed', unmount],
  ])('is recorded when %s', (_name, end) => {
    nudge();
    end();
    expectOneStep(5);
  });

  it('keeps where the pointer last pressed', () => {
    consolePanel = element('DIV', ['[data-console]']);
    send('pointerdown', { target: element('DIV', ['[data-console]']) }, true);
    render();
    press('z', body, { ctrlKey: true });
    expect(state().devices).toHaveLength(1);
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
