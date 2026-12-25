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

/** Every shortcut listed here is handled in the code (Hotkeys.tsx, Console.tsx, Modal.tsx). */
export const hotkeyGroups: HotkeyGroup[] = [
  {
    title: 'General',
    shortcuts: [
      { keys: ['Ctrl', 'Shift', 'S'], description: 'Add a switch to the canvas' },
      { keys: ['Ctrl', 'A'], description: 'Select all devices and cables (not while typing)' },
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
      { keys: ['Double-click'], description: 'Open the console of a device' },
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
        'text-[10px] font-bold font-mono',
        'bg-black/40 border border-white/10',
        'rounded text-zinc-300'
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
      <div className="flex items-center justify-between -mx-6 -mt-4 px-6 py-4 bg-white/[0.02] border-b border-white/5">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-accent-500/10 border border-accent-500/20 rounded-xl">
            <Keyboard className="w-6 h-6 text-accent-400" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">Keyboard shortcuts</h2>
            <p className="text-xs text-zinc-500">Quick keys for the canvas and the console</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close keyboard shortcuts"
          className="p-2 rounded-lg text-zinc-500 hover:text-white hover:bg-white/5 transition-colors"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Content */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mt-6">
        {hotkeyGroups.map((group) => (
          <div key={group.title}>
            <h3 className="text-xs font-bold uppercase tracking-widest text-accent-400 mb-3">
              {group.title}
            </h3>
            <div className="space-y-2">
              {group.shortcuts.map((sh) => (
                <div
                  key={sh.description}
                  className={cn(
                    'flex items-center justify-between gap-4',
                    'px-3 py-2 rounded-lg',
                    'bg-white/[0.03] border border-white/[0.03]'
                  )}
                >
                  <span className="text-xs font-medium text-zinc-400">{sh.description}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    {sh.keys.map((k, j) => (
                      <span key={j} className="flex items-center">
                        <Kbd>{k}</Kbd>
                        {j < sh.keys.length - 1 && <span className="mx-1 text-zinc-600 text-[10px]">+</span>}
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
