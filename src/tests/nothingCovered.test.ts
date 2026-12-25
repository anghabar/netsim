import { describe, expect, it } from 'vitest';
import { isCovered } from '../utils/covered';
import { HEADER_HEIGHT, clearHeaders } from '../utils/mapFit';

const button = { x: 230, y: 8, width: 150, height: 44 };

describe('the close view on a phone', () => {
  it('moves down until no name row is under the button', () => {
    const cards = [{ x: 60, y: 20, width: 300, height: 132 }, { x: 60, y: -60, width: 300, height: 132 }];
    const view = clearHeaders({ x: 0, y: 0, zoom: 1 }, cards, button);
    for (const card of cards) {
      const top = card.y + view.y;
      const under = top < button.y + button.height && top + HEADER_HEIGHT > button.y && card.x + card.width > button.x;
      expect(under).toBe(false);
    }
  });

  it('stays as it was when nothing is under the button', () => {
    const view = { x: 0, y: 0, zoom: 1 };
    expect(clearHeaders(view, [{ x: 0, y: 200, width: 300, height: 132 }], button)).toBe(view);
  });
});

describe('a control under a panel', () => {
  const panel = { left: 0, top: 60, right: 380, bottom: 800 };
  it('is told apart from one beside it', () => {
    expect(isCovered({ left: 100, top: 100, right: 118, bottom: 124 }, [panel])).toBe(true);
    expect(isCovered({ left: 400, top: 100, right: 418, bottom: 124 }, [panel])).toBe(false);
  });
});
