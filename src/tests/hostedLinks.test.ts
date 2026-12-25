import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HostedLinks } from '../components/UI/HostedLinks';

const read = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');
const html = () => renderToStaticMarkup(createElement(HostedLinks));

describe('the links of a hosted copy', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('are not drawn by a build that names no source', () => {
    vi.stubEnv('VITE_SOURCE_URL', '');
    expect(html()).toBe('');
  });

  it('show the source, the licence and the site the build names', () => {
    vi.stubEnv('VITE_SOURCE_URL', 'https://example.com/source');
    vi.stubEnv('VITE_LICENSE_URL', 'https://example.com/licence');
    vi.stubEnv('VITE_SITE_URL', '');
    expect(html()).toContain('href="https://example.com/source"');
    expect(html()).toContain('Source code (AGPL-3.0)');
    expect(html()).toContain('href="https://example.com/licence"');
    expect(html()).not.toContain('About');
  });

  it('are part of the dock and of the start card, not a float over them', () => {
    for (const file of ['components/UI/Sidebar.tsx', 'components/UI/EmptyCanvasHint.tsx']) {
      expect(read(file)).toContain('<HostedLinks');
    }
    expect(read('components/UI/HostedLinks.tsx')).not.toMatch(/\b(fixed|absolute|z-\[)/);
  });

  it('leave the zoom buttons off an empty map', () => {
    expect(read('components/UI/SimulatorCanvas.tsx')).toContain('{devices.length > 0 && <Controls');
    expect(read('components/UI/SimulatorCanvas.tsx')).toContain('{shouldRenderMiniMap && devices.length > 0 && (');
  });
});
