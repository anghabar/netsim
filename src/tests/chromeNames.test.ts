import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EmptyCanvasHint } from '../components/UI/EmptyCanvasHint';

describe('first visit names of the chrome', () => {
  it('explains Map, Rack, Tools, Keys and Quick on the empty canvas', () => {
    const html = renderToStaticMarkup(createElement(EmptyCanvasHint));
    expect(html).toMatch(/Map shows the canvas/);
    expect(html).toMatch(/Rack shows the devices/);
    expect(html).toMatch(/Tools opens the panels/);
    expect(html).toMatch(/Keys lists the shortcuts/);
    expect(html).toMatch(/Quick, in the dock under the map/);
  });
});
