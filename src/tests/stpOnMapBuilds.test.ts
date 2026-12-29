import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildNetworkView } from '../features/guided-labs/domain/network';
import { blockedPortsOnMap, portAccessibleName, portIsStpBlocked } from '../utils/stpMap';
import { buildLab, readLab } from './features/guided-labs/fixtures';

vi.mock('../features/guided-labs/domain/network', async (original) => {
  const real = await original<typeof import('../features/guided-labs/domain/network')>();
  return { ...real, buildNetworkView: vi.fn(real.buildNetworkView) };
});

/** Everything the map asks about spanning tree in one drawing: every port and every cable end. */
function draw(built: ReturnType<typeof buildLab>): void {
  for (const device of built.devices) {
    for (const port of device.ports) portAccessibleName(built.devices, built.cables, device, port);
  }
  for (const cable of built.cables) {
    portIsStpBlocked(built.devices, built.cables, cable.sourceDeviceId, cable.sourcePortId);
    portIsStpBlocked(built.devices, built.cables, cable.targetDeviceId, cable.targetPortId);
  }
  blockedPortsOnMap(built.devices, built.cables);
}

describe('the cost of the spanning tree marks', () => {
  const builds = vi.mocked(buildNetworkView);
  beforeEach(() => {
    builds.mockClear();
  });

  it('builds the view once for a drawing, and again only when the network changes', () => {
    const built = buildLab(readLab('spanning-tree-root'));
    for (const device of built.devices) device.stpEnabled = true;
    builds.mockClear();
    draw(built);
    draw(built);
    expect(builds).toHaveBeenCalledTimes(1);

    built.devices = [...built.devices];
    draw(built);
    expect(builds).toHaveBeenCalledTimes(2);

    built.cables = built.cables.slice(1);
    draw(built);
    expect(builds).toHaveBeenCalledTimes(3);
  });

  it('builds nothing while spanning tree is off', () => {
    const built = buildLab(readLab('spanning-tree-root'));
    for (const device of built.devices) device.stpEnabled = false;
    builds.mockClear();
    draw(built);
    expect(builds).not.toHaveBeenCalled();
  });
});
