import { describe, expect, it } from 'vitest';
import { evaluateLab } from '../../../features/guided-labs/domain/criteria';
import { buildLab, readLab, solve, typeCommands } from './fixtures';

const failedTasks = (result: ReturnType<typeof evaluateLab>): string[] =>
  result.tasks.filter((t) => !t.pass).map((t) => t.taskId);

describe('cli-first-config', () => {
  const lab = readLab('cli-first-config');

  it('is not complete on the untouched topology', () => {
    const built = buildLab(lab);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(result.pass).toBe(false);
    expect(failedTasks(result)).toEqual(['address-first-lan', 'address-second-lan', 'ping-through-router']);
  });

  it('is not complete with the address on the wrong port', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'R1', ['configure terminal', 'interface GigabitEthernet0/0/0', 'ip address 192.0.2.2 255.255.255.0', 'no shutdown', 'end']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toContain('address-first-lan');
  });

  it('is complete once solved', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    expect(evaluateLab(lab, built.devices, built.cables).pass).toBe(true);
  });
});

describe('cli-vlans-trunk', () => {
  const lab = readLab('cli-vlans-trunk');

  it('is not complete on the untouched topology', () => {
    const built = buildLab(lab);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(result.pass).toBe(false);
    expect(failedTasks(result)).toEqual(['create-vlans', 'access-ports', 'configure-trunk', 'verify-isolation']);
  });

  it('is not complete when the trunk on SW2 leaves out VLAN 20', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    await typeCommands(built, 'SW2', ['configure terminal', 'interface GigabitEthernet0/0/24', 'switchport trunk allowed vlan 10', 'end']);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(failedTasks(result)).toEqual(['configure-trunk']);
  });

  it('is complete once solved', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    expect(evaluateLab(lab, built.devices, built.cables).pass).toBe(true);
  });
});

describe('cli-routing-between-vlans', () => {
  const lab = readLab('cli-routing-between-vlans');

  it('is not complete on the untouched topology', () => {
    const built = buildLab(lab);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(result.pass).toBe(false);
    expect(failedTasks(result)).toEqual(['vlans-and-ports', 'vlan-interfaces', 'verify-routing']);
  });

  it('is not complete when the VLAN 20 interface has the wrong address', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    await typeCommands(built, 'SW1', ['configure terminal', 'interface vlan 20', 'ip address 198.51.100.2 255.255.255.0', 'end']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toContain('vlan-interfaces');
  });

  it('is complete once solved', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    expect(evaluateLab(lab, built.devices, built.cables).pass).toBe(true);
  });
});

describe('cli-static-and-default', () => {
  const lab = readLab('cli-static-and-default');

  it('is not complete on the untouched topology', () => {
    const built = buildLab(lab);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(result.pass).toBe(false);
    expect(failedTasks(result)).toEqual(['static-on-r1', 'default-on-r2', 'verify-both-ways']);
  });

  it('is not complete when R2 uses a specific route instead of a default route', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    await typeCommands(built, 'R2', ['configure terminal', 'no ip route 0.0.0.0 0.0.0.0 198.51.100.1', 'ip route 192.0.2.0 255.255.255.0 198.51.100.1', 'end']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['default-on-r2']);
  });

  it('is complete once solved', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    expect(evaluateLab(lab, built.devices, built.cables).pass).toBe(true);
  });
});

describe('cli-ospf-single-area', () => {
  const lab = readLab('cli-ospf-single-area');

  it('is not complete on the untouched topology', () => {
    const built = buildLab(lab);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(result.pass).toBe(false);
    expect(failedTasks(result)).toEqual(['enable-ospf', 'advertise-networks', 'learn-routes', 'verify-ping']);
  });

  it('is not complete when OSPF runs but R2 does not advertise the second transit network', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'R1', ['configure terminal', 'router ospf 1', 'router-id 1.1.1.1', 'network 198.51.100.0 0.0.0.3 area 0', 'network 192.0.2.0 0.0.0.255 area 0', 'end']);
    await typeCommands(built, 'R2', ['configure terminal', 'router ospf 1', 'router-id 2.2.2.2', 'network 198.51.100.0 0.0.0.3 area 0', 'end']);
    await typeCommands(built, 'R3', ['configure terminal', 'router ospf 1', 'router-id 3.3.3.3', 'network 198.51.100.4 0.0.0.3 area 0', 'network 203.0.113.0 0.0.0.255 area 0', 'end']);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(failedTasks(result)).toContain('advertise-networks');
    expect(failedTasks(result)).not.toContain('enable-ospf');
  });

  it('is complete once solved', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    expect(evaluateLab(lab, built.devices, built.cables).pass).toBe(true);
  });
});

describe('cli-access-list', () => {
  const lab = readLab('cli-access-list');

  it('is not complete on the untouched topology, where PC1 reaches PC2', () => {
    const built = buildLab(lab);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(result.pass).toBe(false);
    expect(failedTasks(result)).toEqual(['block-pc1']);
  });

  it('is not complete when the list is applied inbound on the port of PC2', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    await typeCommands(built, 'R1', ['configure terminal', 'interface GigabitEthernet0/0/0', 'no ip access-group 110 in', 'interface GigabitEthernet0/0/1', 'ip access-group 110 in', 'end']);
    expect(failedTasks(evaluateLab(lab, built.devices, built.cables))).toEqual(['block-pc1']);
  });

  it('blocks PC1 and keeps the rest working once solved', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(result.tasks[0].results[0].pass).toBe(true);
    expect(result.pass).toBe(true);
  });
});
