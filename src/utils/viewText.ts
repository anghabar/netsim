import type { CliView, NetworkDevice } from '../types/NetworkTypes';
import { getVendorProfile } from './cliProfiles';

/** Whether the console of this device takes Cisco style commands (configure terminal, end, exit). */
export function isIosStyle(device: Pick<NetworkDevice, 'vendor' | 'model'>): boolean {
  const { id } = getVendorProfile(device.vendor, device.model);
  return id === 'cisco' || id === 'aruba';
}

const IOS_VIEW_NAMES: Partial<Record<CliView, string>> = {
  'user-view': 'privileged mode',
  'system-view': 'configuration mode',
  'interface-view': 'interface mode',
  'pool-view': 'DHCP pool mode',
  'ospf-view': 'router mode',
  'bgp-view': 'router mode',
  'vlan-view': 'VLAN mode',
};

/** The name of a console view as the device's own command style calls it. */
export function viewName(device: Pick<NetworkDevice, 'vendor' | 'model'>, view: CliView): string {
  return (isIosStyle(device) ? IOS_VIEW_NAMES[view] : undefined) ?? view;
}

/** The interface the console is configuring, by the name the device gives it; none in other views. */
export function currentInterfaceName(device: NetworkDevice): string | undefined {
  const { view, currentInterfaceId: id } = device.cliState;
  if (view !== 'interface-view' || !id) return undefined;
  const port = device.ports.find((p) => p.id === id);
  if (port) return port.name;
  const vlan = device.vlanifs?.find((v) => v.id === id);
  if (vlan) return `${isIosStyle(device) ? 'Vlan' : 'Vlanif'}${vlan.vlanId}`;
  return device.ethTrunks?.find((t) => `eth-trunk${t.id}` === id)?.name;
}

/** One sentence saying what to type before a command that needs one of the `required` views. */
export function wrongViewError(device: NetworkDevice, required: readonly string[]): string {
  const ios = isIosStyle(device);
  const view = device.cliState.view;
  const config = ios ? 'configure terminal' : 'system-view';
  const back = ios ? 'exit' : 'quit';
  const wanted = required.includes('system-view') ? 'system-view' : required[0];
  if (wanted === 'user-view') return `Error: Type ${ios ? 'end' : 'return'} first.`;
  if (wanted === 'system-view') {
    return `Error: Type ${view === 'user-view' ? config : back} first.`;
  }
  const enter =
    wanted === 'pool-view' ? (ios ? 'ip dhcp pool <name>' : 'ip pool <name>')
    : wanted === 'ospf-view' ? (ios ? 'router ospf 1' : 'ospf 1')
    : wanted === 'vlan-view' ? 'vlan <id>'
    : wanted === 'bgp-view' ? (ios ? 'router bgp <number>' : 'bgp <number>')
    : 'interface <name>';
  if (view === 'system-view') return `Error: Type ${enter} first.`;
  return `Error: Type ${view === 'user-view' ? config : back}, then ${enter}, first.`;
}
