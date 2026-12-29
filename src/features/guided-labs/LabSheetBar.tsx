import { UiIcon } from '../../components/UI/Icon';

interface LabSheetBarProps {
  line: string;
  folded: boolean;
  onToggle: () => void;
  onClose: () => void;
}

/** One line of the open lab on a phone: the next step, and the fold and close buttons. */
export function LabSheetBar({ line, folded, onToggle, onClose }: LabSheetBarProps) {
  return (
    <div className="flex min-h-[44px] items-center gap-2 px-2">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={!folded}
        aria-label={folded ? 'Show lab steps' : 'Fold lab to the next step'}
        data-lab-sheet-toggle
        className="btn-icon max-md:min-h-[44px] max-md:min-w-[44px]"
      >
        <UiIcon name={folded ? 'grow' : 'minus'} />
      </button>
      <p className="min-w-0 flex-1 truncate text-[14px] font-bold" aria-live="polite">
        {line}
      </p>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close Guided labs"
        className="btn-icon max-md:min-h-[44px] max-md:min-w-[44px]"
      >
        <UiIcon name="close" />
      </button>
    </div>
  );
}
