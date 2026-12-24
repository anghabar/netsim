import { describe, expect, it } from 'vitest';
import { createNetworkStore } from '../store/useNetworkStore';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Two PCs on one switch, cabled or not. */
const lan = () => {
  const store = createNetworkStore();
  const add = (model: 'PC' | 'Huawei-S5700-28TP') => store.getState().addDevice(model).id;
  const [a, b, sw] = [add('PC'), add('PC'), add('Huawei-S5700-28TP')];
  const device = (id: string) => store.getState().devices.find((d) => d.id === id)!;
  const type = async (id: string, ...commands: string[]) => {
    store.getState().openConsole(id);
    const before = device(id).consoleLogs.length;
    for (const command of commands) {
      store.getState().executeCommand(command);
      await settle();
    }
    return device(id).consoleLogs.slice(before).join('\n');
  };
  const cable = (from: string, port: number) =>
    store.getState().addCable({
      id: `c${port}`,
      sourceDeviceId: from,
      sourcePortId: device(from).ports[0].id,
      targetDeviceId: sw,
      targetPortId: device(sw).ports[port].id,
      type: 'copper',
    });
  return { a, b, sw, type, cable };
};

const addressed = async () => {
  const net = lan();
  await net.type(net.a, 'ip set 192.0.2.10 24');
  await net.type(net.b, 'ip set 192.0.2.20 24');
  return net;
};

describe('ping in the console', () => {
  it('gets no reply without cables', async () => {
    const net = await addressed();
    expect(await net.type(net.a, 'ping 192.0.2.20')).toContain('100.00% packet loss');
  });

  it('gets a reply through a switch, and none once the port is in another VLAN', async () => {
    const net = await addressed();
    net.cable(net.a, 0);
    net.cable(net.b, 1);
    expect(await net.type(net.a, 'ping 192.0.2.20')).toContain(' 0.00% packet loss');
    await net.type(net.sw, 'system-view', 'vlan batch 20', 'interface GE0/0/2', 'port link-type access', 'port default vlan 20');
    expect(await net.type(net.a, 'ping 192.0.2.20')).toContain('100.00% packet loss');
    expect(await net.type(net.a, 'traceroute 192.0.2.20')).toContain('unreachable');
  });

  it('can be typed on a switch', async () => {
    const net = await addressed();
    net.cable(net.a, 0);
    await net.type(net.sw, 'system-view', 'interface vlanif1', 'ip address 192.0.2.1 24');
    expect(await net.type(net.sw, 'ping 192.0.2.10')).toContain(' 0.00% packet loss');
  });
});
