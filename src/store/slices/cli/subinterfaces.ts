import type { NetworkDevice, NetworkPort, Subinterface } from '../../../types/NetworkTypes';
import { canonicalPortName } from '../../../utils/ipv4';

const portKey = (name: string): string => canonicalPortName(name).replace(/^(gi|g)(?=\d)/, 'ge');

/** Splits "GE0/0/0.10" into the parent port name and the unit. */
export function splitSubinterfaceName(name: string): { parent: string; unit: number } | null {
  const compact = name.replace(/\s+/g, '');
  const match = /^(.*)\.(\d{1,4})$/.exec(compact);
  if (match === null) return null;
  const unit = Number(match[2]);
  if (!Number.isInteger(unit) || unit < 1 || unit > 4094) return null;
  return { parent: match[1], unit };
}

export function findPortByName(device: NetworkDevice, name: string): NetworkPort | undefined {
  const wanted = portKey(name);
  return (
    device.ports.find((port) => portKey(port.name) === wanted) ??
    device.ports.find((port) => port.name.toLowerCase().endsWith(name.toLowerCase()))
  );
}

export function findSubinterface(device: NetworkDevice, id: string | null | undefined): Subinterface | undefined {
  if (!id) return undefined;
  return (device.subinterfaces ?? []).find((item) => item.id === id);
}

/** Creates the subinterface of a router port when it does not exist yet. */
export function ensureSubinterface(device: NetworkDevice, typedName: string): Subinterface | null {
  if (device.type !== 'Router') return null;
  const split = splitSubinterfaceName(typedName);
  if (split === null) return null;
  const parent = findPortByName(device, split.parent);
  if (parent === undefined) return null;
  device.subinterfaces = device.subinterfaces ?? [];
  const id = `${parent.name}.${split.unit}`;
  const existing = device.subinterfaces.find((item) => item.id === id);
  if (existing) return existing;
  const created: Subinterface = {
    id,
    parentPortId: parent.id,
    unit: split.unit,
    enabled: true,
  };
  device.subinterfaces.push(created);
  return created;
}
