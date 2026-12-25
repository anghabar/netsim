import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { coveredRight } from '../utils/panelSide';

const read = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');

describe('what a tool panel covers on the right', () => {
  it('is its width on that side, narrow beside a lab or wide with the catalogue', () => {
    expect(coveredRight(380, 0)).toBe(380);
    expect(coveredRight(1100, 0)).toBe(1100);
    expect(coveredRight(0, 0)).toBe(0);
  });

  it('is nothing while the panel is on the left beside an open console', () => {
    expect(coveredRight(380, 1)).toBe(0);
  });

  it('takes the width from the panel on screen', () => {
    expect(read('components/tools/FeaturePanelHost.tsx')).toContain('width: panel.offsetWidth');
    expect(read('components/Inspector.tsx')).toContain('useToolPanelBox(state => state.width)');
  });
});
