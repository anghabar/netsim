import { useState } from 'react';
import { FIRST_GUIDED_LAB_ID, openFirstGuidedLab } from '../../features/guided-labs/openFirstLab';
import { useNetworkStore } from '../../store/useNetworkStore';
import { HostedLinks } from './HostedLinks';

/** First screen: says what to do while there is nothing on the canvas. */
export function EmptyCanvasHint() {
  const [busy, setBusy] = useState(false);
  // The window with the map of the labs would lie over part of the card.
  const covered = useNetworkStore((state) => state.activeToolPanel === 'guided-labs');

  const openFirstLab = async () => {
    if (busy) return;
    setBusy(true);
    await openFirstGuidedLab();
    setBusy(false);
  };

  if (covered) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center p-6 max-md:items-start max-md:p-3">
      <div className="px pointer-events-auto max-h-full max-w-sm overflow-y-auto p-4 text-[15px] leading-snug">
        <p className="title mb-2 text-xl">Start here</p>
        <ol className="list-decimal space-y-1 pl-4">
          <li>
            Add two PCs and a switch. Pick Huawei S5700-28TP, or any other switch in the list: for this first cable and
            ping the model does not matter.
          </li>
          <li>Click a port, then a port on the other device, or drag from one port to the other, to join them.</li>
          <li>Open a console with the terminal button on each PC and type ip set 192.0.2.10 24</li>
          <li>Give the second PC ip set 192.0.2.20 24, then type ping 192.0.2.10</li>
        </ol>
        <p className="mt-3 text-[14px] leading-snug text-dim">
          Map shows the canvas. Rack shows the devices in a rack. Labs opens the guided labs and Tools opens the
          panels. Keys lists the shortcuts. Quick, in the dock under the map, places a ready-made topology.
        </p>
        <button
          type="button"
          data-lab={FIRST_GUIDED_LAB_ID}
          onClick={() => { void openFirstLab(); }}
          className="btn btn-go mt-3"
        >
          Open the first lab
        </button>
        <HostedLinks className="mt-3" />
      </div>
    </div>
  );
}
