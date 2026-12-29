import { describe, expect, it } from 'vitest';
import { evaluateLab } from '../../../features/guided-labs/domain/criteria';
import { buildLab, readLab, solve, typeCommands } from './fixtures';

const failedTasks = (result: ReturnType<typeof evaluateLab>): string[] =>
  result.tasks.filter((task) => !task.pass).map((task) => task.taskId);

describe('router subinterfaces', () => {
  it('creates a tagged subinterface, shows it in the running configuration, and routes between VLANs', async () => {
    const lab = readLab('router-on-a-stick');
    const built = buildLab(lab);
    expect(evaluateLab(lab, built.devices, built.cables).pass).toBe(false);

    await typeCommands(built, 'R1', [
      'system-view',
      'interface GE0/0/0.10',
      'dot1q termination vid 10',
      'ip address 192.0.2.1 24',
      'return',
    ]);
    const router = built.devices.find((device) => device.hostname === 'R1');
    const sub = router?.subinterfaces?.find((item) => item.id === 'GE0/0/0.10');
    expect(sub?.vlanId).toBe(10);
    expect(sub?.ipAddress).toBe('192.0.2.1');
    expect(sub?.subnetMask).toBe(24);

    const running = (await typeCommands(built, 'R1', ['display current-configuration'])).join('\n');
    expect(running).toContain('interface GE0/0/0.10');
    expect(running).toContain('dot1q termination vid 10');
    expect(running).toContain('ip address 192.0.2.1 255.255.255.0');

    const brief = (await typeCommands(built, 'R1', ['display ip interface brief'])).join('\n');
    expect(brief).toContain('GE0/0/0.10');
    expect(brief).toContain('192.0.2.1/24');
  });

  it('accepts the Cisco encapsulation form on a Cisco router', async () => {
    const built = buildLab(readLab('cli-first-config'));
    await typeCommands(built, 'R1', [
      'configure terminal',
      'interface GE0/0/0.10',
      'encapsulation dot1Q 10',
      'ip address 192.0.2.1 255.255.255.0',
      'end',
    ]);
    const router = built.devices.find((device) => device.hostname === 'R1');
    expect(router?.subinterfaces?.[0]).toMatchObject({ id: 'GE0/0/0.10', vlanId: 10, ipAddress: '192.0.2.1' });
    const running = (await typeCommands(built, 'R1', ['show running-config'])).join('\n');
    expect(running).toContain('interface GE0/0/0.10');
    expect(running).toContain('encapsulation dot1Q 10');
  });

  it('refuses a VLAN tag on a physical port', async () => {
    const built = buildLab(readLab('router-on-a-stick'));
    const out = await typeCommands(built, 'R1', ['system-view', 'interface GE0/0/0', 'dot1q termination vid 10']);
    expect(out.join('\n')).toMatch(/subinterface/i);
  });
});

describe('lab: router on a stick', () => {
  const lab = readLab('router-on-a-stick');

  it('fails every task on the untouched topology', () => {
    const built = buildLab(lab);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(result.pass).toBe(false);
    expect(failedTasks(result)).toEqual([
      'create-vlans',
      'assign-ports',
      'trunk-to-router',
      'subinterfaces',
      'verify-routing',
    ]);
  });

  it('passes every check once solved through the consoles', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(failedTasks(result)).toEqual([]);
    expect(result.pass).toBe(true);
  });

  it('stays unsolved when the trunk does not carry VLAN 20', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    const sw1 = built.devices.find((device) => device.hostname === 'SW1');
    const trunk = sw1?.ports.find((port) => port.name === 'GE0/0/24');
    if (trunk === undefined) throw new Error('missing trunk');
    trunk.config.allowedVlans = [10];
    const result = evaluateLab(lab, built.devices, built.cables);
    expect(result.tasks.find((task) => task.taskId === 'verify-routing')?.pass).toBe(false);
  });

  it('does not reach a tagged subinterface through an access port', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    await typeCommands(built, 'SW1', [
      'system-view',
      'interface GE0/0/24',
      'undo port trunk allow-pass vlan 10 20',
      'port link-type access',
      'port default vlan 10',
      'return',
    ]);
    const ping = (await typeCommands(built, 'PC1', ['ping 192.0.2.1'])).join('\n');
    expect(ping).not.toContain('Reply from 192.0.2.1:');
    expect(evaluateLab(lab, built.devices, built.cables).pass).toBe(false);
  });

  it('does not reach a tagged subinterface when the trunk sends that VLAN untagged', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    const sw1 = built.devices.find((device) => device.hostname === 'SW1');
    const trunk = sw1?.ports.find((port) => port.name === 'GE0/0/24');
    if (!trunk) throw new Error('missing trunk');
    trunk.config.nativeVlan = 10;
    const ping = (await typeCommands(built, 'PC1', ['ping 192.0.2.1'])).join('\n');
    expect(ping).not.toContain('Reply from 192.0.2.1:');
    expect(evaluateLab(lab, built.devices, built.cables).pass).toBe(false);
  });

  it('shows a shut subinterface as down in the interface table', async () => {
    const built = buildLab(lab);
    await solve(built, lab.id);
    await typeCommands(built, 'R1', ['system-view', 'interface GE0/0/0.10', 'shutdown', 'return']);
    const brief = (await typeCommands(built, 'R1', ['display ip interface brief'])).join('\n');
    const line = brief.split('\n').find((item) => item.includes('GE0/0/0.10')) ?? '';
    expect(line).toMatch(/down|\*down/i);
    expect(evaluateLab(lab, built.devices, built.cables).pass).toBe(false);
  });
});
