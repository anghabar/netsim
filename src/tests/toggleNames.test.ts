import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Toggle } from '../components/UI/Toggle';

const inspector = (): string =>
  readFileSync(join(__dirname, '../components/Inspector.tsx'), 'utf8');

const switchHtml = (name: string): string =>
  renderToStaticMarkup(
    createElement(Toggle, {
      checked: false,
      onChange: () => {},
      'aria-label': name,
    }),
  );

describe('inspector switch names', () => {
  it('puts the given name on the switch', () => {
    const html = switchHtml('Admin Status');
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-label="Admin Status"');
  });

  it('names the admin status, port security and MAC sticky switches', () => {
    const text = inspector();
    expect(text).toMatch(/checked=\{form\.enabled\}[\s\S]*?aria-label="Admin Status"/);
    expect(text).toMatch(/checked=\{form\.portSecurityEnabled\}[\s\S]*?aria-label="Port Security"/);
    expect(text).toMatch(/checked=\{form\.sticky\}[\s\S]*?aria-label="Apply MAC Sticky"/);
  });
});
