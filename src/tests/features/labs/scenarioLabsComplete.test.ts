import { describe, expect, it } from 'vitest';
import { ALL_LABS } from '../../../data/labs/index';
import { createTestStore } from '../../helpers/createTestStore';
import type { Lab } from '../../../types/NetworkTypes';

/**
 * Every scenario lab that is still listed must be finishable: the test types
 * the lab's own listed commands through the console entry point (executeCommand)
 * and reads the lab's own step checks. A step is passed by the first device
 * (named in the step text first) whose typed commands satisfy its checks.
 */
function commandsFor(vendor: string, commands: Record<string, string[] | undefined>): string[] {
  const key = vendor.toLowerCase();
  if (commands[key]) return commands[key] as string[];
  const first = Object.keys(commands).find((k) => Array.isArray(commands[k]));
  return first ? (commands[first] as string[]) : [];
}

function finishLab(lab: Lab): boolean {
  const store = createTestStore();
  store.getState().addLab(lab);
  store.getState().startLab(lab.id, false);
  if (store.getState().currentLabSession === null) return false;
  for (const step of lab.steps) {
    const devices = store.getState().devices;
    const text = `${step.title} ${step.description}`.toLowerCase();
    const named = devices.filter((d) => text.includes(String(d.hostname).toLowerCase()));
    const order = [...named, ...devices.filter((d) => !named.includes(d))];
    let passed = false;
    for (const device of order) {
      store.setState({ activeConsoleId: device.id } as never);
      for (const line of commandsFor(String(device.vendor ?? ''), step.commands as Record<string, string[] | undefined>)) {
        store.getState().executeCommand(line);
      }
      if (store.getState().validateCurrentStep()) {
        store.getState().completeStep(step.id);
        passed = true;
        break;
      }
    }
    if (!passed) return false;
  }
  return store.getState().currentLabSession?.progress.completedSteps.length === lab.steps.length;
}

describe('scenario labs', () => {
  it('lists only labs that can be finished by typing their own commands', () => {
    expect(ALL_LABS.length).toBeGreaterThan(0);
    const unfinished = ALL_LABS.filter((lab) => !finishLab(lab)).map((lab) => lab.id);
    expect(unfinished).toEqual([]);
  });
});
