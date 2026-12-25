import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../wasm/wasmBridge', () => ({
  initWasm: async () => undefined,
  wasmSetTopology: () => undefined,
  wasmGetDevices: () => [],
  wasmExecuteCommand: () => null,
  wasmPing: () => '',
}));

import { buildQuickTopology } from '../../../features/quick-topologies/domain/buildQuickTopology';
import { QUICK_TOPOLOGIES } from '../../../features/quick-topologies/domain/catalog';
import { deviceFactory } from '../../../store/slices/createTopologySlice';
import { CARD_HEIGHT, cardWidth } from '../../../utils/cardSize';
import { cableRoute } from '../../../utils/topology/cableRoute';
import { cardKind, layoutCard, portAnchor } from '../../../utils/topology/linkLayout';
import type { NetworkDevice } from '../../../types/NetworkTypes';

/** Half of the cable hit area drawn by the map. */
const CABLE_HIT = 10;

const cardHeight = (device: NetworkDevice): number =>
  device.type === 'PC' ? CARD_HEIGHT.host : device.type === 'Router' ? CARD_HEIGHT.router : CARD_HEIGHT.switch;

const overlaps = (
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Console button in the card header, left of Delete. */
const headerConsole = (device: NetworkDevice) => ({
  x: device.position.x + cardWidth(device) - 24 - 32 - 6 - 32,
  y: device.position.y + 4 + 16,
  w: 32,
  h: 32,
});

/** Console button that floats above the card when the map is zoomed out. */
const floatingConsole = (device: NetworkDevice) => ({
  x: device.position.x + cardWidth(device) - 24,
  y: device.position.y - 3 - 24,
  w: 24,
  h: 24,
});

const hits = (
  point: { x: number; y: number },
  box: { x: number; y: number; w: number; h: number },
): boolean =>
  point.x >= box.x - CABLE_HIT &&
  point.x <= box.x + box.w + CABLE_HIT &&
  point.y >= box.y - CABLE_HIT &&
  point.y <= box.y + box.h + CABLE_HIT;

const buildLan = () => {
  const definition = QUICK_TOPOLOGIES.find((entry) => entry.id === 'single-switch-lan');
  if (!definition) throw new Error('missing single-switch-lan');
  let next = 0;
  const ids = () => `id-${(next += 1)}`;
  const built = buildQuickTopology(definition, {
    ids,
    createDevice: (model, position) => deviceFactory(model, position, { ids, random: () => 0.5 }),
  });
  if (!built.ok) throw new Error(built.error.detail);
  return built.value;
};

describe('Single-switch LAN on the map', () => {
  it('keeps every PC clear of the switch', () => {
    const { devices } = buildLan();
    const boxes = devices.map((device) => ({
      name: device.hostname,
      x: device.position.x,
      y: device.position.y,
      w: cardWidth(device),
      h: cardHeight(device),
    }));
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        expect(overlaps(boxes[i], boxes[j]), `${boxes[i].name} covers ${boxes[j].name}`).toBe(false);
      }
    }
  });

  it('keeps each cable off the console buttons', () => {
    const { devices, cables } = buildLan();
    const byId = new Map(devices.map((device) => [device.id, device]));
    for (const cable of cables) {
      const source = byId.get(cable.sourceDeviceId)!;
      const target = byId.get(cable.targetDeviceId)!;
      const sourcePort = source.ports.findIndex((port) => port.id === cable.sourcePortId);
      const targetPort = target.ports.findIndex((port) => port.id === cable.targetPortId);
      const from = portAnchor(layoutCard(source), sourcePort);
      const to = portAnchor(layoutCard(target), targetPort);
      const route = cableRoute(
        { x: source.position.x + from.x, y: source.position.y + from.y, cardTop: source.position.y },
        { x: target.position.x + to.x, y: target.position.y + to.y, cardTop: target.position.y },
      );
      for (const device of devices) {
        for (const box of [headerConsole(device), floatingConsole(device)]) {
          const blocked = route.points.some((point) => hits(point, box));
          expect(blocked, `${source.hostname}-${target.hostname} covers the console of ${device.hostname}`).toBe(
            false,
          );
        }
      }
    }
  });

  it('places both PCs under the switch', () => {
    const { devices } = buildLan();
    const sw = devices.find((device) => device.hostname === 'SW1')!;
    for (const host of devices.filter((device) => cardKind(device) === 'host')) {
      expect(host.position.y).toBeGreaterThan(sw.position.y + cardHeight(sw));
    }
  });
});
