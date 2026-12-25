import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import GuidedLabsPanel from '../features/guided-labs/GuidedLabsPanel';

describe('scenario labs on a first visit', () => {
  it('says to start with a guided lab, not with a scenario lab', () => {
    const html = renderToStaticMarkup(createElement(GuidedLabsPanel, { onClose: () => undefined }));
    expect(html).toMatch(/Scenario labs/);
    expect(html).toMatch(/Start with a guided lab above/);
  });
});
