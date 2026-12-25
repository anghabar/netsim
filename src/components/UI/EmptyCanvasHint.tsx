import { useNetworkStore } from '../../store/useNetworkStore';

/** First screen: says what to do while there is nothing on the canvas. */
export function EmptyCanvasHint() {
  // The window with the map of the labs would lie over part of the card.
  const covered = useNetworkStore((state) => state.activeToolPanel === 'guided-labs');
  if (covered) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center p-6 max-md:items-start max-md:pt-3">
      <div className="px max-w-sm p-4 text-[15px] leading-snug">
        <p className="title mb-2 text-xl">Start here</p>
        <ol className="list-decimal space-y-1 pl-4">
          <li>Add two PCs and a switch from the dock under the map.</li>
          <li>Click a port on one device, then a port on the other, to cable them.</li>
          <li>Open a console with the terminal button on each PC and type ip address 192.0.2.10 255.255.255.0</li>
          <li>Give the second PC 192.0.2.20, then type ping 192.0.2.10</li>
        </ol>
        <p className="mt-3 text-dim">Or open Labs for step-by-step labs with checking.</p>
      </div>
    </div>
  );
}
