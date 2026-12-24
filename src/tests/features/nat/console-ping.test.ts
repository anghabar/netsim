import { beforeEach, describe, expect, it } from 'vitest';
import { useNetworkStore } from '../../../store/useNetworkStore';
import { buildLab, readLab } from '../guided-labs/fixtures';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function type(hostname: string, commands: string[]): Promise<string[]> {
  const device = () => useNetworkStore.getState().devices.find((d) => d.hostname === hostname)!;
  useNetworkStore.setState({ activeConsoleId: device().id });
  const before = device().consoleLogs.length;
  for (const command of commands) {
    useNetworkStore.getState().executeCommand(command);
    await settle();
  }
  return device().consoleLogs.slice(before);
}

describe('NAT and the console ping', () => {
  beforeEach(() => {
    const built = buildLab(readLab('nat-pat-small-office'));
    useNetworkStore.setState({ devices: built.devices, cables: built.cables, sessionHistory: {} });
  });

  it('gets no reply without PAT, and fills the translation table with it', async () => {
    expect((await type('PC1', ['ping 203.0.113.10'])).join('\n')).toContain('100.00% packet loss');
    await type('R1', [
      'enable',
      'configure terminal',
      'access-list 1 permit 192.0.2.0 0.0.0.255',
      'interface GigabitEthernet0/0/0',
      'ip nat inside',
      'exit',
      'interface GE0/0/1',
      'ip nat outside',
      'exit',
      'ip nat inside source list 1 interface GE0/0/1 overload',
      'end',
    ]);
    expect((await type('R1', ['show ip nat translations'])).join('\n')).not.toContain('192.0.2.10');
    expect((await type('PC1', ['ping 203.0.113.10'])).join('\n')).toContain('0.00% packet loss');
    const table = (await type('R1', ['show ip nat translations'])).join('\n');
    expect(table).toMatch(/203\.0\.113\.1:1024\s+192\.0\.2\.10/);
    await type('R1', ['clear ip nat translation *']);
    expect((await type('R1', ['show ip nat translations'])).join('\n')).not.toContain('192.0.2.10');
  });
});
