import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LabSheetBar } from '../features/guided-labs/LabSheetBar';
import { panelInsets, viewportInArea } from '../utils/canvasFit';
import { clearView } from '../utils/mapFit';
import {
  controlsAboveSheet,
  controlsLift,
  keepLandscapeLabZoom,
  isBottomSheet,
  labSheetOnPhone,
  labSheetOpenPx,
  panelBottom,
  zoomButtonBoxes,
  zoomButtonsInside,
  zoomControlsCompact,
} from '../utils/labSheet';

const bar = (folded: boolean) =>
  renderToStaticMarkup(
    createElement(LabSheetBar, {
      line: folded ? 'Next step: PC1 is cabled to SW1' : 'Guided labs',
      folded,
      onToggle: () => undefined,
      onClose: () => undefined,
    }),
  );

describe('an open lab on a phone', () => {
  it('is a sheet on a 390 px screen and stays a side panel on a desktop', () => {
    expect(labSheetOnPhone(390, true, 844)).toBe(true);
    expect(labSheetOnPhone(360, true, 640)).toBe(true);
    expect(labSheetOnPhone(390, false, 844)).toBe(false);
    expect(labSheetOnPhone(1440, true, 900)).toBe(false);
    expect(labSheetOnPhone(768, true, 1024)).toBe(false);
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

  it('stays a side panel from 768 px', () => {
    expect(labSheetOnPhone(768, true, 1024)).toBe(false);
    const canvas = { x: 0, y: 0, width: 768, height: 900 };
    const labPanel = { x: 388, y: 80, width: 380, height: 820 };
    expect(isBottomSheet(canvas, labPanel)).toBe(false);
    expect(panelBottom(canvas, [labPanel])).toBe(0);
    expect(panelInsets(canvas, [labPanel]).right).toBeGreaterThan(0);
  });

  it('fits the network into the half the sheet leaves free', () => {
    const bounds = { x: 0, y: 0, width: 300, height: 500 };
    const view = viewportInArea(bounds, 390, 700, { left: 0, right: 0 }, false, 350)!;
    expect((bounds.y + bounds.height) * view.zoom + view.y).toBeLessThanOrEqual(700 - 350);
    expect(bounds.y * view.zoom + view.y).toBeGreaterThanOrEqual(80);
  });

  it('keeps every card above the sheet when clearView has a bottom margin', () => {
    const bounds = { x: 0, y: 0, width: 280, height: 420 };
    const cards = [
      { x: 0, y: 0, width: 120, height: 80 },
      { x: 160, y: 340, width: 120, height: 80 },
    ];
    const view = clearView(bounds, 390, 700, { left: 0, right: 0 }, [], cards, 350)!;
    for (const card of cards) {
      expect((card.y + card.height) * view.zoom + view.y).toBeLessThanOrEqual(700 - 350);
    }
    expect(bounds.y * view.zoom + view.y).toBeGreaterThanOrEqual(80);
  });

  it('folds to one line with the next step', () => {
    const html = bar(true);
    expect(html).toContain('Next step: PC1 is cabled to SW1');
    expect(html).toContain('Show lab steps');
    expect(html).toContain('aria-expanded="false"');
    expect(html.split('Next step:').length).toBe(2);
  });

  it('marks the fold control expanded while the sheet is open', () => {
    const html = bar(false);
    expect(html).toContain('Fold lab to the next step');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('data-lab-sheet-toggle');
  });

  it('keeps the same fold control in both states so focus can stay on it', () => {
    const open = bar(false);
    const folded = bar(true);
    expect(open).toContain('data-lab-sheet-toggle');
    expect(folded).toContain('data-lab-sheet-toggle');
    expect(open).toContain('aria-expanded="true"');
    expect(folded).toContain('aria-expanded="false"');
  });

  it('keeps the side panel on a phone held sideways', () => {
    expect(labSheetOnPhone(667, true, 375)).toBe(false);
    expect(labSheetOnPhone(740, true, 360)).toBe(false);
  });

  it('fits the first lab on a 667 by 375 screen at 0.35 or better', () => {
    // Switch at 100,100 and two PCs at 588,382 and 838,382, with the usual card sizes.
    const bounds = { x: 100, y: 100, width: 888, height: 466 };
    const fitted = viewportInArea(bounds, 667, 270, { left: 64, right: 220 }, false)!;
    const view = keepLandscapeLabZoom(fitted, bounds);
    expect(view.zoom).toBeGreaterThanOrEqual(0.35);
  });

  it('caps the open sheet on a short upright screen with the dock open', () => {
    const dockOpen = 200;
    for (const view of [
      { w: 390, h: 640 },
      { w: 360, h: 640 },
    ]) {
      expect(labSheetOnPhone(view.w, true, view.h)).toBe(true);
      const height = labSheetOpenPx(view.h, dockOpen);
      expect(height).toBeLessThan(view.h * 0.5);
      expect(height).toBeGreaterThanOrEqual(44);
      expect(height + dockOpen + 80).toBeLessThanOrEqual(view.h);
    }
  });

  it('keeps the zoom controls above the folded lab bar', () => {
    const canvas = { x: 0, y: 80, width: 390, height: 700 };
    const bar = { x: 0, y: 736, width: 390, height: 44 };
    expect(isBottomSheet(canvas, bar)).toBe(true);
    const lift = controlsLift(panelBottom(canvas, [bar]));
    expect(lift).toBe(44);
    const controls = { x: 15, y: canvas.y + canvas.height - 15 - 180 - lift, width: 44, height: 180 };
    expect(controlsAboveSheet(controls, bar)).toBe(true);
    const covered = { ...controls, y: controls.y + lift };
    expect(controlsAboveSheet(covered, bar)).toBe(false);
  });

  it('keeps every zoom button inside the map at 360 by 640 with the sheet open', () => {
    // Header ends at 56, the open sheet starts at 271: the free map is 215 px.
    const free = { x: 0, y: 56, width: 360, height: 215 };
    expect(zoomControlsCompact(free.height)).toBe(true);
    const compact = zoomButtonBoxes(free, true);
    expect(compact).toHaveLength(4);
    expect(zoomButtonsInside(free, compact)).toBe(true);
    for (const button of compact) {
      expect(button.height).toBeGreaterThanOrEqual(44);
      expect(button.y).toBeGreaterThanOrEqual(free.y);
      expect(button.y + button.height).toBeLessThanOrEqual(free.y + free.height);
    }
  });

  it('keeps the zoom buttons in one column at 390 by 844 with the sheet open', () => {
    const free = { x: 0, y: 56, width: 390, height: 317 };
    expect(zoomControlsCompact(free.height)).toBe(false);
    expect(zoomButtonsInside(free, zoomButtonBoxes(free, false))).toBe(true);
  });

  it('fits four zoom buttons above the device bar on a phone held sideways', () => {
    // 844 by 390 with the device bar open leaves the map 168 px.
    const css = readFileSync(resolve(__dirname, '../styles/pixel.css'), 'utf8');
    const short = css.slice(css.indexOf('@media (max-height: 500px)')).split('\n}')[0];
    const height = Number(/controls-button \{[^}]*height: (\d+)px/.exec(short)?.[1]);
    expect(height).toBeGreaterThanOrEqual(40);
    expect(4 * height + 4).toBeLessThanOrEqual(168);
    // index.css sets a 15 px margin on '.react-flow__panel.react-flow__controls' later in the cascade.
    expect(short).toContain('.react-flow .react-flow__panel.react-flow__controls { margin: 1px 8px');
  });
});
