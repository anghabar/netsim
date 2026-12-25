import { useState } from 'react';
import { useNetworkStore } from '../../store/useNetworkStore';
import { setActiveLab } from '../../features/guided-labs/domain/activeLab';
import { LAB_LISTINGS, loadGuidedLab } from '../../features/guided-labs/domain/catalog';
import { saveActiveLab } from '../../features/guided-labs/domain/progress';
import { buildGuidedLabTopology } from '../../features/guided-labs/domain/setup';

const FIRST_LAB = LAB_LISTINGS[0];

/** First screen: says what to do while there is nothing on the canvas. */
export function EmptyCanvasHint() {
  const openToolPanel = useNetworkStore((state) => state.openToolPanel);
  const [busy, setBusy] = useState(false);

  const openFirstLab = async () => {
    if (!FIRST_LAB || busy) return;
    setBusy(true);
    const state = useNetworkStore.getState();
    const loaded = await loadGuidedLab(FIRST_LAB.id, (url, init) => fetch(url, init), import.meta.env.BASE_URL);
    if (!loaded.ok) {
      setBusy(false);
      openToolPanel('guided-labs');
      return;
    }
    const built = buildGuidedLabTopology(loaded.value, { ids: state.runtime.ids, random: state.runtime.random });
    if (!built.ok || !state.replaceTopology(built.value).ok) {
      setBusy(false);
      openToolPanel('guided-labs');
      return;
    }
    setActiveLab(loaded.value);
    saveActiveLab(state.runtime.storage, loaded.value);
    openToolPanel('guided-labs');
    setBusy(false);
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center p-6">
      <div className="pointer-events-auto max-w-sm rounded-2xl border border-white/10 bg-black/60 p-5 text-sm text-zinc-300">
        <p className="mb-2 font-bold text-white">Start here</p>
        <ol className="list-decimal space-y-1 pl-4">
          <li>
            Add two PCs and a switch. Pick Huawei S5700-28TP, or any other switch in the list: for this first cable and
            ping the model does not matter.
          </li>
          <li>Click a port, then a port on the other device, or drag from one port to the other, to join them.</li>
          <li>Open a console with the terminal button on each PC and type ip set 192.0.2.10 24</li>
          <li>Give the second PC ip set 192.0.2.20 24, then type ping 192.0.2.10</li>
        </ol>
        <button
          type="button"
          data-lab={FIRST_LAB?.id}
          onClick={() => { void openFirstLab(); }}
          className="mt-3 rounded-xl bg-netsim-cyan px-3 py-2 text-xs font-black uppercase tracking-widest text-black"
        >
          Open the first lab
        </button>
      </div>
    </div>
  );
}
