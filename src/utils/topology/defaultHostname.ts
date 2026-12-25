/**
 * The name a device added by hand gets: short enough to read on the map at the default zoom.
 * The number is the lowest one that no device on the map uses, upper and lower case alike.
 */
export function defaultHostname(model: string, type: string, taken: readonly string[]): string {
  const prefix = model === 'PC' ? 'PC' : model.startsWith('AP-') ? 'AP' : model.startsWith('PHONE-') ? 'Phone' : type === 'Router' ? 'R' : 'SW';
  const used = new Set(taken.map((name) => name.toLowerCase()));
  let number = 1;
  while (used.has(`${prefix}${number}`.toLowerCase())) number += 1;
  return `${prefix}${number}`;
}
