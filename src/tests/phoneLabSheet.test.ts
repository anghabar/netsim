import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LabSheetBar } from '../features/guided-labs/LabSheetBar';
import { panelInsets, viewportInArea } from '../utils/canvasFit';
import { isBottomSheet, labSheetOnPhone, panelBottom } from '../utils/labSheet';

describe('an open lab on a phone', () => {
  it('is a sheet on a 390 px screen and stays a side panel on a desktop', () => {
    expect(labSheetOnPhone(390, true)).toBe(true);
    expect(labSheetOnPhone(390, false)).toBe(false);
    expect(labSheetOnPhone(1440, true)).toBe(false);
    expect(labSheetOnPhone(768, true)).toBe(false);
  });

  it('covers the bottom of the canvas, not a side', () => {
    const canvas = { x: 0, y: 80, width: 390, height: 700 };
    const sheet = { x: 0, y: 430, width: 390, height: 350 };
    expect(isBottomSheet(canvas, sheet)).toBe(true);
    expect(panelBottom(canvas, [sheet])).toBe(350);
    expect(panelInsets(canvas, [sheet])).toEqual({ left: 0, right: 0 });
  });

  it('leaves a desktop side panel as a side inset', () => {
    const canvas = { x: 352, y: 0, width: 1088, height: 900 };
    const labPanel = { x: 0, y: 0, width: 448, height: 900 };
    expect(isBottomSheet(canvas, labPanel)).toBe(false);
    expect(panelBottom(canvas, [labPanel])).toBe(0);
    expect(panelInsets(canvas, [labPanel])).toEqual({ left: 96, right: 0 });
  });

  it('fits the network into the half the sheet leaves free', () => {
    const bounds = { x: 0, y: 0, width: 300, height: 500 };
    const view = viewportInArea(bounds, 390, 700, { left: 0, right: 0 }, false, 350)!;
    expect((bounds.y + bounds.height) * view.zoom + view.y).toBeLessThanOrEqual(700 - 350);
    expect(bounds.y * view.zoom + view.y).toBeGreaterThanOrEqual(80);
  });

  it('folds to one line with the next step', () => {
    const html = renderToStaticMarkup(
      createElement(LabSheetBar, {
        line: 'Next step: PC1 is cabled to SW1',
        folded: true,
        onToggle: () => undefined,
        onClose: () => undefined,
      }),
    );
    expect(html).toContain('Next step: PC1 is cabled to SW1');
    expect(html).toContain('Show lab steps');
    expect(html).toContain('aria-expanded="false"');
    expect(html.split('Next step:').length).toBe(2);
  });
});
