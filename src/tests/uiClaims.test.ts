import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hotkeyGroups } from '../components/HotkeysModal';

const SRC = join(__dirname, '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'tests' ? [] : sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

/** Labels that were untrue in the interface (no encryption, no accounts, no plans, no telemetry, no version written by hand). */
const UNTRUE_LABELS = ['AES-256', 'Free Tier', 'Guest User', 'Live Telemetry', 'SUPRA', 'ENCRYPTION', 'VRP ARCHITECTURE', 'SESSION_TOKEN', 'Ctrl+K', 'Log out', 'PRO MEMBER'];

describe('interface labels', () => {
  it('contains none of the labels that claimed features the simulator does not have', () => {
    const hits: string[] = [];
    for (const file of sourceFiles(join(SRC, 'components')).concat(sourceFiles(join(SRC, 'features')), [join(SRC, 'App.tsx')])) {
      const text = readFileSync(file, 'utf8');
      for (const label of UNTRUE_LABELS) if (text.includes(label)) hits.push(`${relative(SRC, file)}: ${label}`);
    }
    expect(hits).toEqual([]);
  });
});

describe('keyboard shortcut list', () => {
  it('lists only the Ctrl keys that the code handles', () => {
    const handled = new Set(['Shift+S', 'A', 'Z', 'Y', '0', '=', '-', 'L', 'C']);
    const listed = hotkeyGroups.flatMap((g) => g.shortcuts).filter((s) => s.keys[0] === 'Ctrl');
    for (const shortcut of listed) {
      expect(handled.has(shortcut.keys.slice(1).join('+'))).toBe(true);
    }
    expect(listed.length).toBeGreaterThan(0);
  });
});

describe('page description', () => {
  it('promises commands only for the two styles the console teaches', () => {
    const page = readFileSync(join(SRC, '..', 'index.html'), 'utf8');
    // These devices can be placed, but their consoles accept next to no commands.
    expect(page).not.toMatch(/aruba|mikrotik|routeros/i);
    expect(page).toContain('Huawei VRP and Cisco IOS style');
  });
});

describe("page description for shares and search engines", () => {
  it("uses the words of the meta description everywhere", () => {
    const page = readFileSync(join(SRC, "..", "index.html"), "utf8");
    const words = "Open source network simulator. Practice Huawei VRP and Cisco IOS style commands in your browser.";
    expect(page).not.toMatch(/multi-?vendor/i);
    expect(page.split(words).length - 1).toBe(4);
  });
});
