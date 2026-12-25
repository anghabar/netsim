import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { PixelIcon } from '../../../components/UI/PixelIcon';
import type { Lab, LabProgress, LabSession, LabStep } from '../../../types/NetworkTypes';
import { useNetworkStore } from '../../../store/useNetworkStore';
import {
  MAX_EXAM_STRIKES,
  examRemainingSeconds,
  formatClock,
  formatDuration,
  scorePercent,
} from '../domain/labRules';
import { canGoToStep } from '../domain/labSession';
import { useNow } from '../hooks/useNow';
import { StarRow } from './StarRow';

interface StepViewProps {
  step: LabStep;
  stepNumber: number;
  completed: boolean;
  hintsShown: number;
  /** Undefined when hints are not allowed (exam mode). */
  onRevealHint: (() => void) | undefined;
}

function StepView({ step, stepNumber, completed, hintsShown, onRevealHint }: StepViewProps) {
  const submitCurrentStep = useNetworkStore((state) => state.submitCurrentStep);
  const [errors, setErrors] = useState<string[]>([]);
  const hints = step.hints ?? [];

  const handleCheck = () => {
    const result = submitCurrentStep();
    setErrors(result.status === 'failed' ? result.errors : []);
  };

  return (
    <section className="space-y-3">
      <div className="flex items-start gap-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center border-2 border-ink bg-straw text-[13px] font-bold text-ink">
          {stepNumber}
        </span>
        <div className="min-w-0">
          <h4 className="text-[15px] font-bold leading-tight">{step.title}</h4>
          <p className="mt-1 text-[14px] leading-snug">{step.description}</p>
        </div>
        {completed && (
          <PixelIcon name="check" label="Step completed" className="ml-auto text-ok" />
        )}
      </div>

      <ul className="space-y-2">
        {step.instructions.map((instruction, index) => (
          <li key={index} className="flex items-start gap-2 border-2 border-line bg-raised p-2 text-[14px] leading-snug">
            <PixelIcon name="right" className="mt-1" />
            <span>{instruction}</span>
          </li>
        ))}
      </ul>

      {errors.length > 0 && (
        <ul role="alert" className="space-y-1 border-4 border-bad p-2 text-[14px] text-bad">
          {errors.map((error, index) => (
            <li key={index} className="flex items-start gap-2">
              <PixelIcon name="warning" className="mt-1" />
              <span>{error}</span>
            </li>
          ))}
        </ul>
      )}

      {onRevealHint !== undefined && hints.length > 0 && (
        <div className="space-y-2">
          {hints.slice(0, hintsShown).map((hint, index) => (
            <p key={index} className="card text-[14px]">
              {hint}
            </p>
          ))}
          {hintsShown < hints.length && (
            <button
              type="button"
              onClick={onRevealHint}
              className="flex min-h-[32px] items-center gap-2 text-[14px] font-bold text-link underline max-md:min-h-[44px]"
            >
                            Show hint ({hints.length - hintsShown} left)
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={handleCheck}
        className="btn btn-go w-[calc(100%-8px)]"
      >
        Check step
      </button>
    </section>
  );
}

function CompletionCard({ progress, onClose }: { progress: LabProgress; onClose: () => void }) {
  return (
    <section className="space-y-3 text-center" aria-live="polite">
      <h4 className="title text-xl">Lab completed</h4>
      <StarRow count={progress.stars} size={20} />
      <p className="text-sm text-dim">
        {scorePercent(progress.score, progress.maxScore)}% · {formatDuration(progress.timeSpent)} ·{' '}
        {progress.hintsUsed} hints
      </p>
      <button
        type="button"
        onClick={onClose}
        className="btn w-[calc(100%-8px)]"
      >
        Close
      </button>
    </section>
  );
}

interface ActiveLabHudProps {
  session: LabSession;
  lab: Lab;
}

/** Floating panel for the active attempt. Mount it with a key per attempt so its local state resets. */
export function ActiveLabHud({ session, lab }: ActiveLabHudProps) {
  const goToLabStep = useNetworkStore((state) => state.goToLabStep);
  const forceEndExam = useNetworkStore((state) => state.forceEndExam);
  const resetLab = useNetworkStore((state) => state.resetLab);
  const recordHintUsed = useNetworkStore((state) => state.recordHintUsed);
  const [minimized, setMinimized] = useState(false);
  // Revealed hints per step live here, so going back to a step does not count them twice.
  const [hintsShown, setHintsShown] = useState<ReadonlyMap<string, number>>(() => new Map());

  const { currentStep, completedAt, completedSteps } = session.progress;
  const finished = completedAt !== undefined;
  const isExam = session.isExamMode === true;
  const now = useNow(isExam && !finished);
  const remaining = finished ? null : examRemainingSeconds(session, now);

  useEffect(() => {
    if (remaining === 0) forceEndExam();
  }, [remaining, forceEndExam]);

  const step = lab.steps.find((_item, index) => index === currentStep);
  const iconButton = 'btn-icon';

  const revealHint = (stepId: string) => {
    setHintsShown((current) => new Map(current).set(stepId, (current.get(stepId) ?? 0) + 1));
    recordHintUsed();
  };

  return (
    <motion.div
      drag
      dragMomentum={false}
      role="region"
      aria-label={`Active lab: ${lab.title}`}
      data-map-panel
      className="fixed right-6 top-24 z-[70] flex w-96 max-w-[calc(100vw-48px)] flex-col overflow-hidden border-4 border-line bg-panel text-fg"
    >
      <header className="flex cursor-move items-center justify-between gap-2 border-b-4 border-line p-2 pl-3">
        <div className="min-w-0">
          <h3 className="truncate text-[15px] font-bold">{lab.title}</h3>
          <p className="text-[13px] text-dim">
            {finished ? 'Completed' : `Step ${currentStep + 1} of ${lab.steps.length}`}
          </p>
        </div>
        <div className="flex items-center gap-1">
          {remaining !== null && (
            <span className="mr-1 inline-flex items-center gap-1 text-sm font-bold text-bad" aria-label="Time remaining">
              <PixelIcon name="clock" />
              {formatClock(remaining)}
            </span>
          )}
          <button
            type="button"
            onClick={() => setMinimized((value) => !value)}
            aria-label={minimized ? 'Expand lab panel' : 'Minimize lab panel'}
            className={iconButton}
          >
            <PixelIcon name={minimized ? 'grow' : 'minus'} />
          </button>
          <button type="button" onClick={resetLab} aria-label="Exit lab" className={iconButton}>
            <PixelIcon name="close" />
          </button>
        </div>
      </header>

      {!minimized && (
        <div className="custom-scrollbar max-h-[55vh] space-y-3 overflow-y-auto p-3">
          {isExam && !finished && (
            <p className="note flex items-center justify-between text-[14px] font-bold">
              <span>Exam mode</span>
              <span>
                Strikes {session.examStrikes ?? 0}/{MAX_EXAM_STRIKES}
              </span>
            </p>
          )}

          {finished && <CompletionCard progress={session.progress} onClose={resetLab} />}

          {!finished && step !== undefined && (
            <>
              <StepView
                key={step.id}
                step={step}
                stepNumber={currentStep + 1}
                completed={completedSteps.includes(step.id)}
                hintsShown={hintsShown.get(step.id) ?? 0}
                onRevealHint={isExam ? undefined : () => revealHint(step.id)}
              />
              <nav className="flex items-center justify-between border-t-4 border-dotted border-mauve pt-2" aria-label="Lab steps">
                <button
                  type="button"
                  onClick={() => goToLabStep(currentStep - 1)}
                  disabled={currentStep === 0}
                  aria-label="Previous step"
                  className={iconButton}
                >
                  <PixelIcon name="left" />
                </button>
                <div className="flex items-center gap-1">
                  {lab.steps.map((item, index) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => goToLabStep(index)}
                      disabled={!canGoToStep(session, lab, index)}
                      aria-label={`Go to step ${index + 1}`}
                      aria-current={index === currentStep ? 'step' : undefined}
                      className={`h-3 border-2 border-line ${
                        index === currentStep ? 'w-6 bg-straw' : completedSteps.includes(item.id) ? 'w-3 bg-green' : 'w-3'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => goToLabStep(currentStep + 1)}
                  disabled={!canGoToStep(session, lab, currentStep + 1)}
                  aria-label="Next step"
                  className={iconButton}
                >
                  <PixelIcon name="right" />
                </button>
              </nav>
            </>
          )}
        </div>
      )}
    </motion.div>
  );
}
