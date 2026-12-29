import { useEffect } from 'react';
import { UiIcon } from '../../../components/UI/Icon';
import { escapeClosesExam } from '../../../utils/canvasKeys';
import type { LabSession } from '../../../types/NetworkTypes';
import {
  EXAM_PASS_RATIO,
  MAX_EXAM_STRIKES,
  evaluateExam,
  formatDuration,
  type ExamFailureReason,
} from '../domain/labRules';

const REASON_LABELS: Record<ExamFailureReason, string> = {
  score: `Score below ${Math.round(EXAM_PASS_RATIO * 100)}%`,
  time: 'Time limit reached',
  strikes: 'Too many strikes',
};

interface ExamResultModalProps {
  session: LabSession;
  onClose: () => void;
  onRetry: () => void;
}

export function ExamResultModal({ session, onClose, onRetry }: ExamResultModalProps) {
  useEffect(() => {
    if (session.isExamMode !== true) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (!escapeClosesExam(event.key, true)) return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session.isExamMode, onClose]);

  if (session.isExamMode !== true) return null;

  const outcome = evaluateExam(session);
  const { score, maxScore } = session.progress;
  const stats = [
    { label: 'Score', value: `${outcome.percent}%`, detail: `${score}/${maxScore} pts` },
    {
      label: 'Time',
      value: formatDuration(outcome.timeSpentSeconds),
      detail: outcome.timeLimitSeconds > 0 ? `Limit ${formatDuration(outcome.timeLimitSeconds)}` : 'No limit',
    },
    { label: 'Strikes', value: String(outcome.strikes), detail: `Max ${MAX_EXAM_STRIKES}` },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exam-result-title"
      className="fixed inset-0 z-[6000] flex items-center justify-center bg-ink/80 p-4 text-center"
    >
      <div className="max-h-full w-full max-w-md overflow-y-auto border border-line bg-panel p-6 text-fg">
        <div
          className={`mb-4 inline-flex border border-line-strong p-4 ${outcome.passed ? 'bg-green text-ink' : 'bg-select text-fg'}`}
        >
          <UiIcon name={outcome.passed ? 'trophy' : 'close'} size={42} />
        </div>
        <h2 id="exam-result-title" className="title mb-3 text-2xl">
          {outcome.passed ? 'Exam passed' : 'Exam not passed'}
        </h2>

        {outcome.reasons.length > 0 && (
          <ul className="mb-4 space-y-1 text-sm font-bold text-bad">
            {outcome.reasons.map((reason) => (
              <li key={reason}>{REASON_LABELS[reason]}</li>
            ))}
          </ul>
        )}

        <dl className="mb-6 grid grid-cols-3 gap-3">
          {stats.map((stat) => (
            <div key={stat.label} className="border border-line bg-raised p-2">
              <dt className="text-[13px] text-dim">{stat.label}</dt>
              <dd className="text-lg font-bold">{stat.value}</dd>
              <dd className="text-[12px] text-dim">{stat.detail}</dd>
            </div>
          ))}
        </dl>

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="btn flex-1"
          >
            Back to labs
          </button>
          <button
            type="button"
            onClick={onRetry}
            className="btn btn-go flex-1"
          >
            Retry
          </button>
        </div>
      </div>
    </div>
  );
}
