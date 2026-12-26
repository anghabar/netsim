import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');

describe('keyboard access', () => {
  it('makes the inspector switch a focusable switch', () => {
    const text = src('components/UI/Toggle.tsx');
    expect(text).toContain('role="switch"');
    expect(text).toContain('aria-checked={checked}');
    expect(text).toContain('focus-visible:ring-2');
    expect(text).not.toMatch(/<div[\s\S]*onClick=\{\(\) => !disabled && onChange/);
  });

  it('lets a keyboard select a port on a device card', () => {
    const text = src('components/NetworkNode.tsx');
    expect(text).toContain('aria-label={ariaName}');
    expect(text).toContain('onPortClick(deviceId, p.id)');
    expect(text).toMatch(/<button[\s\S]*aria-label=\{ariaName\}/);
  });

  it('keeps a visible focus ring on the console command line and the shared tabs', () => {
    const consoleText = src('components/Console.tsx');
    expect(consoleText).not.toContain('outline-none text-white focus:ring-0');
    expect(consoleText).toContain('focus-visible:ring-2');
    const tabs = src('components/UI/Tabs.tsx');
    expect(tabs).not.toContain('focus:outline-none');
    expect(tabs).toContain('focus-visible:ring-2');
  });
});
