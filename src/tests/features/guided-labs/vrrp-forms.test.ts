import { describe, expect, it } from 'vitest';
import { buildLab, readLab, typeCommands } from './fixtures';

const enter = ['system-view', 'vlan batch 10', 'interface vlanif10', 'ip address 192.0.2.2 24'];
const groupOf = (built: ReturnType<typeof buildLab>, hostname: string) =>
  built.devices.find((d) => d.hostname === hostname)?.vlanifs?.find((v) => v.id === 'vlanif10')?.vrrp?.[0];

// The form is the one in Huawei's S5700 Configuration Guide (Reliability), "Example for Configuring
// a VRRP Group in Active/Standby Mode": vrrp vrid 1 virtual-ip, priority and preempt-mode timer delay.
describe('the VRRP command', () => {
  const lab = readLab('vrrp-gateway');

  it('takes the VRP form and writes it in the configuration', async () => {
    const built = buildLab(lab);
    const lines = await typeCommands(built, 'SW1', [...enter,
      'vrrp vrid 1 virtual-ip 192.0.2.1', 'vrrp vrid 1 priority 120', 'vrrp vrid 1 preempt-mode timer delay 20',
      'vrrp vrid 1 timer advertise 2', 'return', 'display current-configuration']);
    expect(groupOf(built, 'SW1')).toMatchObject({ id: '1', virtualIp: '192.0.2.1', priority: 120, preemptDelay: 20, advertiseInterval: 2 });
    const text = lines.join('\n');
    for (const line of ['virtual-ip 192.0.2.1', 'priority 120', 'preempt-mode timer delay 20', 'timer advertise 2']) {
      expect(text).toContain(` vrrp vrid 1 ${line}`);
    }
  });

  it('refuses the form without vrid on a VRP switch', async () => {
    const built = buildLab(lab);
    const lines = await typeCommands(built, 'SW1', [...enter, 'vrrp 1 virtual-ip 192.0.2.1']);
    expect(lines.join('\n')).toContain('vrrp vrid <id>');
    expect(groupOf(built, 'SW1')).toBeUndefined();
  });

  it('leaves a Cisco console as it was', async () => {
    const built = buildLab(lab);
    const index = built.devices.findIndex((d) => d.hostname === 'SW1');
    built.devices[index] = { ...built.devices[index], vendor: 'Cisco' };
    const { VrrpCommand } = await import('../../../store/slices/cli/commands/interface/VrrpCommand');
    const device = { ...built.devices[index], vlanifs: [{ id: 'vlanif10', vlanId: 10 }],
      cliState: { ...built.devices[index].cliState, view: 'interface-view', currentInterfaceId: 'vlanif10' } };
    const context = { device, args: ['vrrp', '1', 'priority', '120'] } as unknown as Parameters<InstanceType<typeof VrrpCommand>['validate']>[0];
    expect(new VrrpCommand().validate(context).valid).toBe(true);
  });

  it('removes a whole group with undo vrrp vrid', async () => {
    const built = buildLab(lab);
    await typeCommands(built, 'SW1', [...enter,
      'vrrp vrid 1 virtual-ip 192.0.2.1', 'vrrp vrid 1 priority 120', 'vrrp vrid 2 virtual-ip 192.0.2.5',
      'undo vrrp vrid 1', 'return']);
    expect(groupOf(built, 'SW1')?.id).toBe('2');
    const text = (await typeCommands(built, 'SW1', ['display current-configuration'])).join('\n');
    expect(text).not.toContain(' vrrp vrid 1 ');
    expect(text).toContain(' vrrp vrid 2 virtual-ip 192.0.2.5');
  });

  it('removes only the named address, and the group goes when none is left', async () => {
    const built = buildLab(lab);
    const lines = await typeCommands(built, 'SW1', [...enter,
      'vrrp vrid 1 virtual-ip 192.0.2.1', 'vrrp vrid 1 priority 120',
      'undo vrrp vrid 1 virtual-ip 192.0.2.9', 'return', 'display current-configuration']);
    expect(groupOf(built, 'SW1')).toMatchObject({ id: '1', virtualIp: '192.0.2.1', priority: 120 });
    expect(lines.join('\n')).toContain(' vrrp vrid 1 virtual-ip 192.0.2.1');
    await typeCommands(built, 'SW1', ['system-view', 'interface vlanif10',
      'undo vrrp vrid 1 virtual-ip 192.0.2.1', 'return']);
    expect(groupOf(built, 'SW1')).toBeUndefined();
  });
});
