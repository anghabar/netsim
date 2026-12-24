import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('pictures named by index.html', () => {
  it('are all in the public folder', () => {
    const html = readFileSync('index.html', 'utf8');
    const names = [...html.matchAll(/https:\/\/app\.netsim\.dev\/([\w-]+\.(?:png|jpg))/g)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((name) => !existsSync(`public/${name}`))).toEqual([]);
  });
});
