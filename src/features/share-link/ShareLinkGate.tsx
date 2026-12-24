import { useEffect, useRef, useState } from 'react';
import { useNetworkStore } from '../../store/useNetworkStore';
import { isLabInProgress } from '../../store/topologyAutosave';
import { describeWorkspaceError } from '../workspace/domain/workspaceModel';
import { cleanAddress, LAB_RUNNING_MESSAGE, loadPendingLink, openPendingLink, type PendingLink } from './domain/openLink';
import { readShareHash } from './domain/shareLink';
import { nextInCycle } from './domain/focusCycle';

type View = { kind: 'none' } | { kind: 'error'; message: string } | { kind: 'ask'; pending: PendingLink };

const BUTTON = 'rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-50';

const plural = (count: number, noun: string): string => `${count} ${noun}${count === 1 ? '' : 's'}`;

/** Watches the address for a shared link and asks before putting it on the canvas. */
export function ShareLinkGate() {
  const [view, setView] = useState<View>({ kind: 'none' });
  const dialog = useRef<HTMLDivElement>(null);
  const deviceCount = useNetworkStore((state) => state.devices.length);
  const labRunning = useNetworkStore((state) => isLabInProgress(state.currentLabSession));

  useEffect(() => {
    let latest = 0;
    const read = (): void => {
      const link = readShareHash(window.location.hash);
      if (link === null) return;
      latest += 1;
      const mine = latest;
      void loadPendingLink(link, {
        state: useNetworkStore.getState,
        fetcher: (url, init) => fetch(url, init),
        baseUrl: import.meta.env.BASE_URL,
      }).then((result) => {
        if (mine !== latest) return;
        // An open panel would keep showing the lab that was active before.
        useNetworkStore.getState().closeToolPanel();
        setView(result.ok ? { kind: 'ask', pending: result.value } : { kind: 'error', message: result.error });
      });
    };
    read();
    window.addEventListener('hashchange', read);
    return () => {
      latest += 1;
      window.removeEventListener('hashchange', read);
    };
  }, []);

  // The dialog is modal: Escape closes it and Tab stays inside it, wherever the focus is.
  const open_ = view.kind !== 'none';
  useEffect(() => {
    if (!open_) return undefined;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        cleanAddress(window.history, window.location);
        setView({ kind: 'none' });
        return;
      }
      if (event.key !== 'Tab' || dialog.current === null) return;
      const items = Array.from(dialog.current.querySelectorAll<HTMLElement>('button:not([disabled])'));
      if (items.length === 0) return;
      event.preventDefault();
      const next = nextInCycle(items.indexOf(document.activeElement as HTMLElement), items.length, event.shiftKey);
      items[next].focus();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open_]);

  if (view.kind === 'none') return null;

  const close = (): void => {
    cleanAddress(window.history, window.location);
    setView({ kind: 'none' });
  };

  const open = (pending: PendingLink): void => {
    const result = openPendingLink(pending, useNetworkStore.getState);
    if (!result.ok) {
      setView({ kind: 'error', message: result.error });
      return;
    }
    close();
  };

  const saveAndOpen = (pending: PendingLink): void => {
    const saved = useNetworkStore.getState().workspaceSaveSnapshot('Before opening a link');
    if (!saved.ok) {
      setView({ kind: 'error', message: describeWorkspaceError(saved.error) });
      return;
    }
    open(pending);
  };

  return (
    <div className="fixed inset-0 z-[6000] flex items-center justify-center bg-black/70 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-link-title"
        ref={dialog}
        className="w-full max-w-sm space-y-3 rounded-2xl border border-white/10 bg-[#0b0c0d] p-5 text-white shadow-2xl"
      >
        <h2 id="share-link-title" className="text-sm font-bold">
          {view.kind === 'error'
            ? 'The link was not opened'
            : view.pending.lab === null
              ? 'Open the shared network?'
              : `Start the lab "${view.pending.lab.title}"?`}
        </h2>

        {view.kind === 'error' ? (
          <p role="alert" className="text-xs text-rose-300">
            {view.message}
          </p>
        ) : (
          <>
            <p className="text-xs text-zinc-300">
              It has {plural(view.pending.topology.devices.length, 'device')} and{' '}
              {plural(view.pending.topology.cables.length, 'link')}.
              {view.pending.lab === null && ' It was made by whoever sent you the link: check it as you would any file.'}
            </p>
            {labRunning && <p className="text-xs text-amber-200">{LAB_RUNNING_MESSAGE}</p>}
            {!labRunning && deviceCount > 0 && (
              <p className="text-xs text-amber-200">
                It replaces the {plural(deviceCount, 'device')} on your canvas.
              </p>
            )}
          </>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" autoFocus className={BUTTON} onClick={close}>
            {view.kind === 'error' ? 'Close' : 'Cancel'}
          </button>
          {view.kind === 'ask' && deviceCount > 0 && (
            <button type="button" disabled={labRunning} className={BUTTON} onClick={() => saveAndOpen(view.pending)}>
              Save a snapshot and open
            </button>
          )}
          {view.kind === 'ask' && (
            <button type="button" disabled={labRunning} className={BUTTON} onClick={() => open(view.pending)}>
              {deviceCount > 0 ? 'Replace and open' : 'Open'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
