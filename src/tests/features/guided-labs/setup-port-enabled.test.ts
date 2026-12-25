import { describe, expect, it } from 'vitest';
import { evaluateLab } from '../../../features/guided-labs/domain/criteria';
import { parseGuidedLab } from '../../../features/guided-labs/domain/guards';
import { buildNetworkView } from '../../../features/guided-labs/domain/network';
import { buildLab, readLab, solve, typeCommands } from './fixtures';

const shutInterconnect = () => {
  const raw = JSON.parse(JSON.stringify(readLab('static-routes'))) as Record<string, unknown>;
  const setup = raw.setup as { ports: Array<Record<string, unknown>> };
  const port = setup.ports.find((item) => item.device === 'R1' && item.port === 'GE0/0/0');
  if (port === undefined) throw new Error('missing R1 interconnect');
  port.enabled = false;
  const parsed = parseGuidedLab(raw);
  if (!parsed.ok) throw new Error(`lab is invalid at ${parsed.error.path}`);
  return parsed.value;
};

describe('lab setup port enabled', () => {
  it('starts a cabled port shut, with the same state as shutdown', () => {
    const built = buildLab(shutInterconnect());
    const r1 = built.devices.find((device) => device.hostname === 'R1');
    const port = r1?.ports.find((item) => item.name === 'GE0/0/0');
    expect(port?.config.enabled).toBe(false);
    expect(port?.status).toBe('down');
    const view = buildNetworkView(built.devices, built.cables);
    expect(port !== undefined && view.linkUp(port)).toBe(false);
  });

  it('leaves other ports up and reachable checks fail while the interconnect is shut', async () => {
    const lab = shutInterconnect();
    const built = buildLab(lab);
    await solve(built, 'static-routes');
    const r1 = built.devices.find((device) => device.hostname === 'R1');
    const lan = r1?.ports.find((item) => item.name === 'GE0/0/1');
    expect(lan?.config.enabled).toBe(true);
    expect(lan?.status).toBe('up');
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(result.pass).toBe(false);
    expect(result.tasks.find((task) => task.taskId === 'verify-reachability')?.pass).toBe(false);
  });

  it('passes the reachability checks after the learner brings the port up', async () => {
    const lab = shutInterconnect();
    const built = buildLab(lab);
    await solve(built, 'static-routes');
    await typeCommands(built, 'R1', ['system-view', 'interface GE0/0/0', 'undo shutdown', 'return']);
    const r1 = built.devices.find((device) => device.hostname === 'R1');
    const port = r1?.ports.find((item) => item.name === 'GE0/0/0');
    expect(port?.config.enabled).toBe(true);
    expect(port?.status).toBe('up');
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(result.pass).toBe(true);
  });
});
