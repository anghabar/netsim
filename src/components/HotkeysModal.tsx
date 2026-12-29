import { Modal } from './UI/Modal';
import { Keyboard, X } from 'lucide-react';
import { cn } from '../utils/cn';

interface HotkeysModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export interface HotkeyGroup {
  title: string;
  shortcuts: {
    keys: string[];
    description: string;
  }[];
}

/** Every shortcut listed here is handled in the code (Hotkeys.tsx, Console.tsx, Inspector.tsx, Modal.tsx). Cmd is accepted in place of Ctrl. */
export const hotkeyGroups: HotkeyGroup[] = [
  {
    title: 'General',
    shortcuts: [
      { keys: ['Ctrl', 'Shift', 'S'], description: 'Add a switch to the canvas' },
      { keys: ['Ctrl', 'A'], description: 'Select all devices and cables (not while typing)' },
      { keys: ['Ctrl', 'Z'], description: 'Undo the last map change. Console configuration is not undone (not while typing)' },
      { keys: ['Ctrl', 'Y'], description: 'Redo the last map change. Console configuration is not undone (not while typing)' },
      { keys: ['Esc'], description: 'Close the open window or panel' },
    ],
  },
  {
    title: 'Canvas',
    shortcuts: [
      { keys: ['Ctrl', '0'], description: 'Fit the whole network on screen' },
      { keys: ['Ctrl', '='], description: 'Zoom in' },
      { keys: ['Ctrl', '-'], description: 'Zoom out' },
      { keys: ['Drag'], description: 'Drag on an empty part of the canvas to move the view' },
    ],
  },
  {
    title: 'Devices',
    shortcuts: [
      { keys: ['Arrow keys'], description: 'Move between devices, or move the selected device' },
      { keys: ['Enter'], description: 'Open the console of the focused device' },
      { keys: ['Double-click'], description: 'Open the console of a device' },
      { keys: ['I'], description: 'Open the inspector of the selected device (not while typing)' },
      { keys: ['Click a port'], description: 'Click a port, then a port on the other device, to join them' },
      { keys: ['Drag from a port'], description: 'Drag from one port to another to add a cable' },
    ],
  },
  {
    title: 'Console',
    shortcuts: [
      { keys: ['Tab'], description: 'Complete the command you are typing' },
      { keys: ['↑', '↓'], description: 'Go back and forward through earlier commands' },
      { keys: ['Enter'], description: 'Run the command' },
      { keys: ['Ctrl', 'L'], description: 'Clear the console output' },
      { keys: ['Ctrl', 'C'], description: 'Clear the line you are typing' },
    ],
  },
];

function Kbd({ children }: { children: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex items-center justify-center',
        'min-w-[24px] h-5 px-1.5',
        'text-[13px] font-bold font-mono',
        'bg-raised border border-line',
        'text-fg'
      )}
    >
      {children}
    </kbd>
  );
}

/** Lists the keyboard shortcuts. Opened from the "Keyboard shortcuts" button in the top toolbar. */
export function HotkeysModal({ isOpen, onClose }: HotkeysModalProps) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} size="full" showCloseButton={false}>
      {/* Header */}
      <div className="flex items-center justify-between -mx-6 -mt-6 px-6 py-4 bg-raised border-b border-line">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-raised border border-line">
            <Keyboard className="w-6 h-6 text-link" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-fg">Keyboard shortcuts</h2>
            <p className="text-[14px] text-dim">Quick keys for the canvas and the console</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close keyboard shortcuts"
          className="btn-icon"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Content */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mt-6">
        {hotkeyGroups.map((group) => (
          <div key={group.title}>
            <h3 className="text-[14px] font-bold text-link mb-3">
              {group.title}
            </h3>
            <div className="space-y-2">
              {group.shortcuts.map((sh) => (
                <div
                  key={sh.description}
                  className={cn(
                    'flex items-center justify-between gap-4',
                    'px-3 py-2 ',
                    'bg-raised border border-line'
                  )}
                >
                  <span className="text-[14px] font-medium text-dim">{sh.description}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    {sh.keys.map((k, j) => (
                      <span key={j} className="flex items-center">
                        <Kbd>{k}</Kbd>
                        {j < sh.keys.length - 1 && <span className="mx-1 text-dim text-[13px]">+</span>}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
