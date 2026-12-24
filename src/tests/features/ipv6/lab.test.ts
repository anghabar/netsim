import { describe, expect, it } from 'vitest';
import { evaluateLab } from '../../../features/guided-labs/domain/criteria';
import { buildLab, readLab, solve, typeCommands } from '../guided-labs/fixtures';

const lab = readLab('ipv6-static-route');
const failedTasks = (result: ReturnType<typeof evaluateLab>): string[] =>
  result.tasks.filter((t) => !t.pass).map((t) => t.taskId);

describe('lab: IPv6 static routes between two networks', () => {
  it('fails every task on the untouched topology', () => {
    const built = buildLab(lab);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(result.pass).toBe(false);
    expect(failedTasks(result)).toEqual(['lan-addresses', 'link-and-gateways', 'static-routes', 'verify']);
  });

  it('passes every check once solved through the consoles', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(failedTasks(result)).toEqual([]);
    expect(result.pass).toBe(true);
  });

  it('keeps the routing task open when a router has the route but no unicast routing', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    await typeCommands(built, 'R2', ['configure terminal', 'no ipv6 unicast-routing']);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(failedTasks(result)).toEqual(['verify']);
  });

  it('wrong answer: a route with the wrong next hop fails the route task and the reachability', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    // Wrong answer typed on R2: next hop is R2's own LAN address, not the link address of R1.
    await typeCommands(built, 'R2', ['configure terminal', 'no ipv6 route 2001:db8:1::/64', 'ipv6 route 2001:db8:1::/64 2001:db8:2::1']);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(failedTasks(result)).toEqual(['static-routes', 'verify']);
    const route = result.tasks.find((t) => t.taskId === 'static-routes')?.results.find((r) => !r.pass);
    expect(route?.detail).toContain('R2 has no IPv6 route to 2001:db8:1::/64 via 2001:db8:12::1');
  });

  it('wrong answer: a route to the wrong prefix does not count', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    await typeCommands(built, 'R1', ['configure terminal', 'no ipv6 route 2001:db8:2::/64', 'ipv6 route 2001:db8:2::/48 2001:db8:12::2']);
    const result = evaluateLab(lab, built.devices, built.cables);
    // A /48 route still carries the traffic to PC2, so only the route check fails.
    expect(failedTasks(result)).toEqual(['static-routes']);
  });

  it('wrong answer: the PC gateway points at the wrong router address', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    await typeCommands(built, 'PC1', ['ipv6 gateway 2001:db8:2::1']);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(failedTasks(result)).toEqual(['link-and-gateways', 'verify']);
  });
});
