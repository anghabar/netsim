import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');

// React Flow takes a pointer that moves on a card for a card drag, and on the map for a map
// drag, unless the control says otherwise; the click is then lost.
describe('the controls drawn on the map', () => {
  // React Flow itself puts `nopan` on every cable and, while the map is unlocked, on every card.
  it('keep a press that moves a little: console button, ports and cable controls', () => {
    const node = read('components/NetworkNode.tsx');
    expect(node).toContain('className="nodrag nopan bg-panel');
    expect(node).toContain('className="nodrag nopan net-port');
    expect(read('components/edges/SmartEdge.tsx')).toContain('className="nodrag nopan');
  });
});
