// @vitest-environment node
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
import { beforeAll, describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'tests' || name === 'pkg' ? [] : sourceFiles(path);
    return /\.(tsx?|jsx?)$/.test(name) ? [path] : [];
  });
}

/** Class names in the sources that only exist if the theme is loaded or a stylesheet defines them. */
function usedThemeClasses(): string[] {
  const themeClass =
    /^-?(bg|text|border|ring|shadow|from|via|to|fill|stroke|outline|animate|rounded|font|ease|duration|z|backdrop-blur)(-[a-z0-9]+)+(\/[0-9]+)?$/;
  const found = new Set<string>();
  for (const file of sourceFiles(join(root, 'src'))) {
    for (const token of readFileSync(file, 'utf8').split(/[\s'"`{}<>;,=?]+/)) {
      if (themeClass.test(token.split(':').pop()!.replace(/^!|!$/g, ''))) found.add(token);
    }
  }
  return [...found].sort();
}

describe('theme', () => {
  let css = '';

  beforeAll(async () => {
    const from = join(root, 'src/index.css');
    css = (await postcss([tailwind()]).process(readFileSync(from, 'utf8'), { from })).css;
  }, 30_000);

  const hasRule = (name: string) => {
    const selector = '.' + name.replace(/([^a-zA-Z0-9_-])/g, '\\$1');
    for (let at = css.indexOf(selector); at >= 0; at = css.indexOf(selector, at + 1)) {
      if (!/[a-zA-Z0-9_\\-]/.test(css[at + selector.length] ?? '')) return true;
    }
    return false;
  };

  it('has a style rule for every theme class used in the sources', () => {
    const used = usedThemeClasses();
    expect(used.length).toBeGreaterThan(200);
    expect(used.filter((name) => !hasRule(name))).toEqual([]);
  });

  it('builds the brand colours', () => {
    for (const name of ['bg-netsim-cyan', 'text-netsim-cyan', 'bg-netsim-purple', 'border-netsim-pink/30']) {
      expect(hasRule(name), name).toBe(true);
    }
  });
});
