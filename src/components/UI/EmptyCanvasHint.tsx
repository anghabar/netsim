import { useState } from 'react';
import { FIRST_GUIDED_LAB_ID, openFirstGuidedLab } from '../../features/guided-labs/openFirstLab';

/** First screen: says what to do while there is nothing on the canvas. */
export function EmptyCanvasHint() {
  const [busy, setBusy] = useState(false);

  const openFirstLab = async () => {
    if (busy) return;
    setBusy(true);
    await openFirstGuidedLab();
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
        <p className="mt-3 text-xs leading-snug text-zinc-400">
          Map shows the canvas. Rack shows the devices in a rack. Tools opens the panels, including Labs. Keys lists
          the shortcuts. Quick, in the side bar, places a ready-made topology.
        </p>
        <button
          type="button"
          data-lab={FIRST_GUIDED_LAB_ID}
          onClick={() => { void openFirstLab(); }}
          className="mt-3 rounded-xl bg-netsim-cyan px-3 py-2 text-xs font-black uppercase tracking-widest text-black"
        >
          Open the first lab
        </button>
      </div>
    </div>
  );
}
