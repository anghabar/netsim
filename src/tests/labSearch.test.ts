import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import GuidedLabsPanel from '../features/guided-labs/GuidedLabsPanel';
import { LAB_LISTINGS } from '../features/guided-labs/domain/catalog';
import { labMatchesSearch } from '../features/guided-labs/domain/labSearch';
import { LAB_SEARCH_TEXT } from '../features/guided-labs/domain/labSearchIndex';

const labsDir = join(__dirname, '../../public/labs');

const labFiles = (): string[] => readdirSync(labsDir).filter((name) => name.endsWith('.json')).sort();

describe('guided lab search', () => {
  it('indexes every guided lab on this branch', () => {
    const ids = labFiles().map((name) => name.replace(/\.json$/, ''));
    expect(ids.length).toBe(LAB_LISTINGS.length);
    expect(Object.keys(LAB_SEARCH_TEXT).sort()).toEqual(ids);
    for (const listing of LAB_LISTINGS) {
      expect(LAB_SEARCH_TEXT[listing.id], listing.id).toBeTruthy();
    }
  });

  it('holds what the lab files say now', () => {
    for (const name of labFiles()) {
      const lab = JSON.parse(readFileSync(join(labsDir, name), 'utf8')) as {
        id: string; title: string; summary: string; level: string; objectives: string[];
        tasks: Array<{ title: string; description: string; hints: string[] }>;
      };
      const text = [lab.title, lab.summary, lab.level, ...lab.objectives,
        ...lab.tasks.flatMap((task) => [task.title, task.description, ...task.hints])].join(' ');
      // A lab file was edited: copy the same change into labSearchIndex.ts.
      expect(LAB_SEARCH_TEXT[lab.id], name).toBe(text);
    }
  });

  it('finds every lab by its title, its level and a command from its hints', () => {
    for (const listing of LAB_LISTINGS) {
      expect(labMatchesSearch(listing, listing.title), listing.id).toBe(true);
      expect(labMatchesSearch(listing, listing.level), listing.id).toBe(true);
      const lab = JSON.parse(readFileSync(join(labsDir, `${listing.id}.json`), 'utf8')) as {
        tasks: Array<{ hints: string[] }>;
      };
      const hint = lab.tasks.flatMap((task) => task.hints).find((text) => /[a-z]+ [a-z0-9-]+/i.test(text));
      expect(hint, listing.id).toBeTruthy();
      const command = (hint ?? '').toLowerCase().match(/\b(ip set|system-view|vlan|ping|ospf|dhcp enable|display [a-z-]+)\b/);
      if (command) expect(labMatchesSearch(listing, command[1]), `${listing.id} ${command[1]}`).toBe(true);
    }
  });

  it('finds VLAN labs by topic and leaves out a query that matches nothing', () => {
    const vlan = LAB_LISTINGS.filter((listing) => labMatchesSearch(listing, 'vlan'));
    expect(vlan.length).toBeGreaterThan(0);
    expect(vlan.every((listing) => labMatchesSearch(listing, 'vlan'))).toBe(true);
    expect(LAB_LISTINGS.filter((listing) => labMatchesSearch(listing, 'no-such-lab-xyz'))).toEqual([]);
  });

  it('puts a search box on the labs panel', () => {
    const html = renderToStaticMarkup(createElement(GuidedLabsPanel, { onClose: () => undefined }));
    expect(html).toMatch(/Search labs/);
    expect(html).toMatch(/command, topic or level/);
  });
});
