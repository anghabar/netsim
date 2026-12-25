/** A letter pressed on its own, outside a field: the only case where it is a shortcut. */
export function isPlainKey(event: KeyboardEvent, key: string): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.defaultPrevented) return false;
  if (event.key.toLowerCase() !== key) return false;
  const target = event.target as HTMLElement | null;
  return !target?.isContentEditable && !['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName ?? '');
}
