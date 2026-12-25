import { useState } from 'react';
import { useNetworkStore } from '../../../store/useNetworkStore';
import { isLabInProgress } from '../../../store/topologyAutosave';
import { cn } from '../../../utils/cn';
import { applyQuickTopology, describeQuickTopologyError } from '../applyQuickTopology';
import { QUICK_TOPOLOGIES } from '../domain/catalog';
import {
  cancelQuickTopology,
  chooseQuickTopology,
  confirmQuickTopology,
  IDLE_STEP,
  type QuickTopologyStep,
} from '../domain/confirmation';

type Notice = { tone: 'success' | 'error'; text: string };

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Sidebar tab that lists the built-in starter topologies and loads one onto the canvas. */
export function QuickTopologiesTab() {
  const deviceCount = useNetworkStore((state) => state.devices.length);
  const cableCount = useNetworkStore((state) => state.cables.length);
  const labRunning = useNetworkStore((state) => isLabInProgress(state.currentLabSession));
  const [step, setStep] = useState<QuickTopologyStep>(IDLE_STEP);
  const [notice, setNotice] = useState<Notice | null>(null);

  const pendingId = step.kind === 'awaiting-confirmation' ? step.topologyId : null;

  const load = (topologyId: string): void => {
    const applied = applyQuickTopology(topologyId, useNetworkStore.getState());
    setNotice(
      applied.ok
        ? {
            tone: 'success',
            text: `Loaded "${applied.value.title}": ${plural(applied.value.deviceCount, 'device')}, ${plural(applied.value.cableCount, 'cable')}.`,
          }
        : { tone: 'error', text: describeQuickTopologyError(applied.error) },
    );
  };

  const handleChoose = (topologyId: string): void => {
    // Read the canvas at click time, not from the last render.
    const state = useNetworkStore.getState();
    const decision = chooseQuickTopology(topologyId, {
      deviceCount: state.devices.length,
      cableCount: state.cables.length,
    });
    setStep(decision.step);
    setNotice(null);
    if (decision.apply !== null) load(decision.apply);
  };

  const handleConfirm = (topologyId: string): void => {
    const decision = confirmQuickTopology(step, topologyId);
    setStep(decision.step);
    if (decision.apply !== null) load(decision.apply);
  };

  return (
    <div className="space-y-2">
      <p className="text-[13px] leading-snug text-dim">
        Load a small ready-made topology onto the canvas. Everything is built locally in your browser.
      </p>

      {labRunning && (
        <p className="note text-[13px]">A lab is in progress. Finish or reset it to load a quick topology.</p>
      )}

      <ul className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] items-start gap-3">
        {QUICK_TOPOLOGIES.map((topology) => {
          const awaiting = pendingId === topology.id;
          return (
            <li key={topology.id} className="space-y-3">
              <button
                type="button"
                disabled={labRunning}
                aria-expanded={awaiting}
                onClick={() => handleChoose(topology.id)}
                className={cn(
                  'card w-full text-left hover:bg-straw hover:text-ink',
                  awaiting && 'bg-straw text-ink',
                  labRunning && 'cursor-not-allowed opacity-50',
                )}
              >
                <span className="block text-[15px] font-bold leading-tight">{topology.title}</span>
                <span className="mt-1 block text-[13px] leading-snug">{topology.summary}</span>
                <span className="mt-1 block font-mono text-[12px]">
                  {plural(topology.nodes.length, 'device')} · {plural(topology.links.length, 'cable')}
                </span>
              </button>

              {awaiting && (
                <div role="alertdialog" aria-label={`Replace the current topology with ${topology.title}`} className="note space-y-2">
                  <p className="text-[13px] leading-snug">
                    This removes the current topology ({plural(deviceCount, 'device')}, {plural(cableCount, 'cable')})
                    and cannot be undone.
                  </p>
                  <div className="flex gap-1">
                    <button type="button" onClick={() => handleConfirm(topology.id)} className="btn flex-1">
                      Replace
                    </button>
                    <button type="button" onClick={() => setStep(cancelQuickTopology())} className="btn flex-1">
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <p
        role="status"
        aria-live="polite"
        className={cn('min-h-[1rem] text-[13px] font-bold', notice?.tone === 'error' ? 'text-bad' : 'text-ok')}
      >
        {notice?.text ?? ''}
      </p>
    </div>
  );
}
