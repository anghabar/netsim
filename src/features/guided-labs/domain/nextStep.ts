import type { GuidedLab, LabCheckResult, Criterion } from './types';

/** What the learner can do now: the first check of the lab that is not met. */
export interface NextStep {
  taskId: string;
  taskTitle: string;
  /** The words of the unmet check, as the lab writes them. */
  label: string;
  /** The device the check is about, to open its console. */
  device: string | null;
}

const deviceOf = (criterion: Criterion): string | null => {
  if ('device' in criterion && typeof criterion.device === 'string') return criterion.device;
  if ('from' in criterion && typeof criterion.from === 'string') return criterion.from;
  if ('a' in criterion && typeof criterion.a === 'string') return criterion.a;
  return null;
};

export function nextStep(lab: GuidedLab, result: LabCheckResult): NextStep | null {
  for (const task of lab.tasks) {
    const checked = result.tasks.find((t) => t.taskId === task.id);
    const at = task.criteria.findIndex((_criterion, i) => checked?.results[i]?.pass !== true);
    if (at >= 0) {
      const criterion = task.criteria[at];
      return { taskId: task.id, taskTitle: task.title, label: criterion.label, device: deviceOf(criterion) };
    }
  }
  return null;
}

/** How many checks of the lab are met. */
export function metCount(lab: GuidedLab, result: LabCheckResult): { met: number; all: number } {
  let met = 0;
  let all = 0;
  for (const task of lab.tasks) {
    const checked = result.tasks.find((t) => t.taskId === task.id);
    task.criteria.forEach((_criterion, i) => {
      all += 1;
      if (checked?.results[i]?.pass === true) met += 1;
    });
  }
  return { met, all };
}
