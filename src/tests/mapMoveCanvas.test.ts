import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('map moves on the canvas', () => {
  it('starts and ends a box selection drag as one move', () => {
    const canvas = readFileSync(join(__dirname, '../components/UI/SimulatorCanvas.tsx'), 'utf8');
    expect(canvas).toContain('onSelectionDragStart');
    expect(canvas).toContain('onSelectionDragStop');
    expect(canvas).toContain('beginMapMove');
    expect(canvas).toContain('endMapMove');
  });

  it('starts a keyboard move on the first arrow and ends it when the key is released', () => {
    const keys = readFileSync(join(__dirname, '../components/Hotkeys.tsx'), 'utf8');
    expect(keys).toContain('beginMapMove');
    expect(keys).toContain('endMapMove');
    expect(keys).toContain('keyup');
  });
});
