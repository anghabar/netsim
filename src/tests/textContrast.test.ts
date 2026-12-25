// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../..');
/** The lightest dark surface that carries grey text. */
const SURFACE = '#14171a';

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

describe('grey text', () => {
  it('has at least 4.5 to 1 contrast on the dark surfaces', async () => {
    const from = resolve(root, 'src/index.css');
    const css = (await postcss([tailwind()]).process(readFileSync(from, 'utf8'), { from })).css;
    for (const shade of [500, 600, 700, 800]) {
      const rule = new RegExp(`\\.text-zinc-${shade}\\s*\\{\\s*color:\\s*([^;}]+)`).exec(css);
      expect(rule, `text-zinc-${shade}`).not.toBeNull();
      let value = rule![1].trim();
      const variable = /var\((--[\w-]+)/.exec(value);
      if (variable) value = new RegExp(`${variable[1]}:\\s*([^;}]+)`).exec(css)![1].trim();
      expect(value, `text-zinc-${shade}`).toMatch(/^#[0-9a-f]{6}$/i);
      const [light, dark] = [luminance(value), luminance(SURFACE)];
      expect((light + 0.05) / (dark + 0.05), `text-zinc-${shade}`).toBeGreaterThanOrEqual(4.5);
    }
  }, 30_000);
});
