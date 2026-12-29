/** One device on the map, with the place the arrow keys use to find a neighbour. */
export interface CanvasDevice {
  id: string;
  x: number;
  y: number;
}

const ARROWS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

export function isArrowKey(key: string): boolean {
  return ARROWS.has(key);
}

/**
 * The device an arrow key moves to. Right and left look along the map, then by height.
 * Up and down look by height, then across. A key with no device that way stays put.
 * With no device focused, the first arrow focuses the top-left device.
 */
export function nextDevice(devices: readonly CanvasDevice[], fromId: string | null, key: string): string | null {
  if (!isArrowKey(key) || devices.length === 0) return fromId;
  if (fromId === null || !devices.some((device) => device.id === fromId)) {
    return [...devices].sort((a, b) => a.x - b.x || a.y - b.y || a.id.localeCompare(b.id))[0].id;
  }
  const from = devices.find((device) => device.id === fromId) as CanvasDevice;
  let best: { id: string; primary: number; secondary: number } | null = null;
  for (const device of devices) {
    if (device.id === fromId) continue;
    const dx = device.x - from.x;
    const dy = device.y - from.y;
    if (key === 'ArrowRight' && dx <= 0) continue;
    if (key === 'ArrowLeft' && dx >= 0) continue;
    if (key === 'ArrowDown' && dy <= 0) continue;
    if (key === 'ArrowUp' && dy >= 0) continue;
    const primary = key === 'ArrowLeft' || key === 'ArrowRight' ? Math.abs(dx) : Math.abs(dy);
    const secondary = key === 'ArrowLeft' || key === 'ArrowRight' ? Math.abs(dy) : Math.abs(dx);
    const score = primary + 2 * secondary;
    if (
      best === null ||
      score < best.primary ||
      (score === best.primary && secondary < best.secondary) ||
      (score === best.primary && secondary === best.secondary && device.id < best.id)
    ) {
      best = { id: device.id, primary: score, secondary };
    }
  }
  return best?.id ?? fromId;
}

/** Enter on the device card itself opens its console. A port button inside the card keeps Enter. */
export function enterOpensConsole(key: string, onDeviceCard: boolean): boolean {
  return key === 'Enter' && onDeviceCard;
}

/** Escape closes the exam result while that dialog is the one on screen. */
export function escapeClosesExam(key: string, examOpen: boolean): boolean {
  return key === 'Escape' && examOpen;
}

interface ClosestTarget {
  closest: (selector: string) => ClosestTarget | null;
  classList?: { contains: (name: string) => boolean };
  getAttribute?: (name: string) => string | null;
  tagName?: string;
  isContentEditable?: boolean;
}

export interface CanvasKeyTarget {
  kind: 'card' | 'pane' | 'selection' | 'outside';
  id: string | null;
  selected: boolean;
  onCard: boolean;
}

const asTarget = (target: EventTarget | null): ClosestTarget | null => {
  if (!target || typeof target !== 'object') return null;
  const node = target as unknown as ClosestTarget;
  return typeof node.closest === 'function' ? node : null;
};

/** Where a key landed: a device card, the map pane, or somewhere else in the app. */
export function canvasKeyTarget(target: EventTarget | null): CanvasKeyTarget {
  const node = asTarget(target);
  if (!node) return { kind: 'outside', id: null, selected: false, onCard: false };
  const card = node.closest('.react-flow__node');
  if (card) {
    return {
      kind: 'card',
      id: card.getAttribute?.('data-id') ?? null,
      selected: card.classList?.contains('selected') === true,
      onCard: node === card,
    };
  }
  if (node.closest('.react-flow__nodesselection-rect') || node.closest('.react-flow__nodesselection')) {
    return { kind: 'selection', id: null, selected: true, onCard: false };
  }
  const pane = node.closest('.react-flow__pane');
  if (pane && (node === pane || node.classList?.contains('react-flow__pane') === true)) {
    return { kind: 'pane', id: null, selected: false, onCard: false };
  }
  return { kind: 'outside', id: null, selected: false, onCard: false };
}

export interface CanvasKeyEvent {
  key: string;
  target: EventTarget | null;
  defaultPrevented: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  repeat: boolean;
  preventDefault: () => void;
  stopPropagation: () => void;
}

const typing = (target: EventTarget | null): boolean => {
  const node = asTarget(target);
  if (!node) return false;
  if (node.isContentEditable) return true;
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(node.tagName ?? '');
};

/**
 * Arrow keys move between cards only when the focus is on the map and the focused
 * card is not selected. A selected card keeps the arrows, so React Flow can move it.
 * A key outside the map is left alone.
 */
export function handleCanvasKeyDown(
  event: CanvasKeyEvent,
  nodes: ReadonlyArray<{ id: string; position: { x: number; y: number } }>,
  onPickDevice: (id: string) => void,
  onOpenConsole: (id: string) => void,
  focusDevice: (id: string) => void,
  modalOpen: boolean,
): void {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
  if (typing(event.target) || modalOpen) return;

  const place = canvasKeyTarget(event.target);
  if (place.kind === 'outside' || place.kind === 'selection') return;

  const devices: CanvasDevice[] = nodes.map((node) => ({ id: node.id, x: node.position.x, y: node.position.y }));

  if (isArrowKey(event.key)) {
    if (place.kind === 'card' && place.selected) return;
    if (place.kind === 'card' && !place.onCard) return;
    const next = nextDevice(devices, place.id, event.key);
    if (!next) return;
    event.preventDefault();
    event.stopPropagation();
    onPickDevice(next);
    focusDevice(next);
    return;
  }

  if (enterOpensConsole(event.key, place.onCard) && place.id) {
    event.preventDefault();
    onPickDevice(place.id);
    onOpenConsole(place.id);
  }
}
