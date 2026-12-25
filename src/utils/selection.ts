interface Change {
  type: string;
  id?: string;
  selected?: boolean;
}

/** The selected devices after the changes the map reports; the same set when nothing changed. */
export function applySelection(current: ReadonlySet<string>, changes: readonly Change[]): ReadonlySet<string> {
  let next: Set<string> | null = null;
  for (const change of changes) {
    if (change.type !== 'select' || !change.id || current.has(change.id) === Boolean(change.selected)) continue;
    next ??= new Set(current);
    if (change.selected) next.add(change.id);
    else next.delete(change.id);
  }
  return next ?? current;
}
