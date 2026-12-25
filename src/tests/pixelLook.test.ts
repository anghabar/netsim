import { describe, expect, it } from 'vitest';
import { LAB_LISTINGS } from '../features/guided-labs/domain/catalog';
import { LAB_TOPICS, topicOfLab } from '../features/guided-labs/domain/labMap';
import { evaluateLab } from '../features/guided-labs/domain/criteria';
import { metCount, nextStep } from '../features/guided-labs/domain/nextStep';
import { consoleWidth } from '../utils/consoleWidth';
import { applyTheme, currentTheme, keepTheme, otherTheme, storedTheme, THEME_KEY } from '../utils/theme';
import { buildLab, readLab } from './features/guided-labs/fixtures';

describe('day and night', () => {
  const memory = () => {
    const kept = new Map<string, string>();
    return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
  };

  it('follows the system until a choice is made, then keeps the choice', () => {
    const store = memory();
    expect(storedTheme(() => store)).toBeNull();
    expect(currentTheme(null, true)).toBe('dark');
    expect(currentTheme(null, false)).toBe('light');
    keepTheme(() => store, otherTheme('dark'));
    expect(storedTheme(() => store)).toBe('light');
    expect(currentTheme(storedTheme(() => store), true)).toBe('light');
  });

  it('marks the page only with a kept choice', () => {
    const set: string[][] = [];
    const root = { setAttribute: (n: string, v: string) => void set.push([n, v]) };
    applyTheme(root, null);
    applyTheme(root, 'dark');
    expect(set).toEqual([['data-theme', 'dark']]);
  });

  it('works when the browser refuses storage, and ignores a value it did not write', () => {
    const refused = () => {
      throw new Error('denied');
    };
    expect(storedTheme(refused)).toBeNull();
    expect(() => keepTheme(refused, 'dark')).not.toThrow();
    expect(storedTheme(() => ({ getItem: (k) => (k === THEME_KEY ? 'blue' : null), setItem: () => {} }))).toBeNull();
  });
});

describe('the map of the labs', () => {
  it('has a named place for every guided lab', () => {
    expect(LAB_LISTINGS.filter((lab) => topicOfLab(lab.id) === 'more').map((lab) => lab.id)).toEqual([]);
    for (const lab of LAB_LISTINGS) expect(LAB_TOPICS.some((topic) => topic.id === topicOfLab(lab.id))).toBe(true);
  });
});

describe('the next step of a lab', () => {
  it('names the first check that is not met, and its device', () => {
    const lab = readLab('vlans-and-trunks');
    const built = buildLab(lab);
    const { devices, cables } = built;
    const result = evaluateLab(lab, devices, cables);
    expect(nextStep(lab, result)).toEqual({
      taskId: 'create-vlans',
      taskTitle: 'Create the VLANs',
      label: 'VLAN 10 exists on SW1',
      device: 'SW1',
    });
    const count = metCount(lab, result);
    expect(count.all).toBe(13);
    expect(count.met).toBeLessThan(count.all);
  });

  it('has nothing to say when every check is met', () => {
    const lab = readLab('vlans-and-trunks');
    const all = {
      labId: lab.id,
      pass: true,
      tasks: lab.tasks.map((task) => ({
        taskId: task.id,
        pass: true,
        results: task.criteria.map((criterion) => ({ criterion, pass: true, detail: '' })),
      })),
    };
    expect(nextStep(lab, all)).toBeNull();
    expect(metCount(lab, all)).toEqual({ met: 13, all: 13 });
  });
});

describe('the console window', () => {
  it('takes about a third of the screen, between 420 and 600 pixels', () => {
    expect([390, 768, 1440, 1920, 2560].map(consoleWidth)).toEqual([420, 388, 461, 600, 600]);
  });
});
