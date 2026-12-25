import { useState } from 'react';
import { PixelIcon } from '../../../components/UI/PixelIcon';
import type { Lab, LabProgress } from '../../../types/NetworkTypes';
import { isSuccessfulAttempt } from '../domain/labHistory';
import { scorePercent } from '../domain/labRules';
import { StarRow } from './StarRow';

const DIFFICULTY_STYLES = new Map<string, string>([
  ['basic', 'bg-green'],
  ['intermediate', 'bg-sky'],
  ['advanced', 'bg-orange'],
]);
const DEFAULT_DIFFICULTY_STYLE = 'bg-straw';

interface LabCardProps {
  lab: Lab;
  best: LabProgress | undefined;
  /** True when starting the lab would replace a non-empty canvas. */
  replacesCanvas: boolean;
  onStart: (labId: string, examMode: boolean) => void;
}

export function LabCard({ lab, best, replacesCanvas, onStart }: LabCardProps) {
  const [examMode, setExamMode] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const completed = best !== undefined && isSuccessfulAttempt(best);
  const percent = best ? scorePercent(best.score, best.maxScore) : 0;
  const difficultyStyle = DIFFICULTY_STYLES.get(lab.difficulty) ?? DEFAULT_DIFFICULTY_STYLE;

  const handleStart = () => {
    if (replacesCanvas && !confirming) {
      setConfirming(true);
      return;
    }
    onStart(lab.id, examMode);
  };

  const startLabel = confirming
    ? 'Replace canvas and start'
    : examMode
      ? 'Start exam'
      : completed
        ? 'Repeat lab'
        : 'Start lab';

  return (
    <article aria-label={`Lab: ${lab.title}`} className="flex h-full flex-col overflow-hidden border-4 border-line bg-raised">
      <div className="flex-1 space-y-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-bold leading-tight">{lab.title}</h3>
          <StarRow count={best?.stars ?? 0} />
        </div>
        <p className="line-clamp-2 text-sm">{lab.description}</p>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className={`border-2 border-ink px-2 text-[13px] font-bold text-ink ${difficultyStyle}`}>{lab.difficulty}</span>
          <span className="inline-flex items-center gap-1">
            <PixelIcon name="clock" />
            {lab.estimatedTime} min
          </span>
          <span>{lab.certification.toUpperCase()}</span>
        </div>
        <ul className="space-y-1">
          {lab.objectives.slice(0, 2).map((objective, index) => (
            <li key={index} className="flex items-start gap-2 text-sm">
              <PixelIcon name="right" className="mt-1" />
              <span className="line-clamp-2">{objective}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-2 border-t-2 border-line p-3">
        {best && (
          <p className="flex justify-between text-[13px]">
            <span>Best attempt</span>
            <span>{percent}%</span>
          </p>
        )}

        <button
          type="button"
          role="switch"
          aria-checked={examMode}
          onClick={() => setExamMode((value) => !value)}
          className="flex min-h-[32px] items-center gap-2 text-sm max-md:min-h-[44px]"
        >
          <span className={`flex h-5 w-10 items-center border-2 border-line px-0.5 ${examMode ? 'justify-end bg-orange' : 'justify-start'}`}>
            <span className="block h-3 w-3 bg-fg" />
          </span>
          Exam mode (timed, no hints)
        </button>

        {confirming && (
          <p className="text-sm font-bold text-warn" role="status">
            Starting this lab replaces the devices currently on the canvas.
          </p>
        )}

        <button
          type="button"
          onClick={handleStart}
          className={`btn w-[calc(100%-8px)] ${examMode || confirming ? 'btn-danger' : 'btn-go'}`}
        >
          <PixelIcon name="play" />
          {startLabel}
        </button>
      </div>
    </article>
  );
}
