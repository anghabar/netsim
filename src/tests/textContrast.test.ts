// @vitest-environment node
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
import { preprocessCSS, resolveConfig } from 'vite';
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

const contrast = (a: string, b: string): number => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'tests' || name === 'pkg' ? [] : sources(path);
    return /\.tsx?$/.test(name) ? [readFileSync(path, 'utf8')] : [];
  });
}

describe('grey text', () => {
  // The pixel look replaced most grey classes, so only the shades still written in a component have a rule.
  it('has at least 4.5 to 1 contrast on the dark surfaces', async () => {
    const from = resolve(root, 'src/index.css');
    const css = (await postcss([tailwind()]).process(readFileSync(from, 'utf8'), { from })).css;
    const written = sources(resolve(root, 'src')).join('\n');
    for (const shade of [500, 600, 700, 800].filter((s) => written.includes(`text-zinc-${s}`))) {
      const rule = new RegExp(`\\.text-zinc-${shade}\\s*\\{\\s*color:\\s*([^;}]+)`).exec(css);
      expect(rule, `text-zinc-${shade}`).not.toBeNull();
      let value = rule![1].trim();
      const variable = /var\((--[\w-]+)/.exec(value);
      if (variable) value = new RegExp(`${variable[1]}:\\s*([^;}]+)`).exec(css)![1].trim();
      expect(value, `text-zinc-${shade}`).toMatch(/^#[0-9a-f]{6}$/i);
      expect(contrast(value, SURFACE), `text-zinc-${shade}`).toBeGreaterThanOrEqual(4.5);
    }
  }, 30_000);
});

/** The variables of one theme, with every `var(--x)` followed to its colour. */
function theme(night: boolean): (name: string) => string {
  const css = postcss.parse(readFileSync(resolve(root, 'src/styles/variables.css'), 'utf8'));
  const values = new Map<string, string>();
  css.walkRules((rule) => {
    const wanted = night ? rule.selector === ':root' || rule.selector === ":root[data-theme='dark']" : rule.selector === ':root';
    if (wanted && rule.parent?.type === 'root') rule.walkDecls(/^--/, (d) => void values.set(d.prop, d.value));
  });
  const read = (name: string): string => {
    const value = values.get(name);
    if (value === undefined) throw new Error(`no variable ${name}`);
    const next = /^var\((--[\w-]+)\)$/.exec(value);
    return next ? read(next[1]) : value;
  };
  return read;
}

describe('the two themes', () => {
  it.each([false, true])('keep every kind of text readable (night: %s)', (night) => {
    const colour = theme(night);
    for (const text of ['--text', '--muted', '--ok', '--bad', '--warn', '--link']) {
      for (const surface of ['--bg', '--panel', '--raised']) {
        expect(contrast(colour(text), colour(surface)), `${text} on ${surface}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('keeps text readable on the coloured grounds and on the console screen', () => {
    const colour = theme(false);
    for (const ground of ['--straw', '--cream', '--sky', '--orange', '--green']) {
      expect(contrast(colour('--ink'), colour(ground)), `ink on ${ground}`).toBeGreaterThanOrEqual(4.5);
    }
    for (const text of ['--screen-text', '--straw', '--sky', '--orange', '--sky-light', '--green-light', '--red-light']) {
      expect(contrast(colour(text), colour('--screen')), `${text} on the screen`).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(colour('--cream'), colour('--red-dark'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colour('--cream'), colour('--screen-raised'))).toBeGreaterThanOrEqual(4.5);
  });

  it('gives the night the same values whether the system or the button chose it', () => {
    const css = postcss.parse(readFileSync(resolve(root, 'src/styles/variables.css'), 'utf8'));
    const blocks: string[] = [];
    css.walkRules(/data-theme/, (rule) => void blocks.push(rule.nodes.map((n) => n.toString().trim()).join(';')));
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toBe(blocks[1]);
  });
});

describe('the style sheet of the build', () => {
  // Vite inlines the imports itself and drops one that follows another statement, so Tailwind alone does not show it.
  it('has the colours, the letters and the shared classes', async () => {
    const from = resolve(root, 'src/index.css');
    const config = await resolveConfig({}, 'build', 'production');
    const { code } = await preprocessCSS(readFileSync(from, 'utf8'), from, config);
    for (const part of ['--straw:', '@font-face', '.btn-go', '.field']) expect(code, part).toContain(part);
  }, 30_000);
});
