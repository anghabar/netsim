/** First screen: says what to do while there is nothing on the canvas. */
export function EmptyCanvasHint() {
  return (
    <div className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center p-6">
      <div className="max-w-sm rounded-2xl border border-white/10 bg-black/60 p-5 text-sm text-zinc-300">
        <p className="mb-2 font-bold text-white">Start here</p>
        <ol className="list-decimal space-y-1 pl-4">
          <li>Add two PCs and a switch from the device list on the left.</li>
          <li>Click a port on one device, then a port on the other, to cable them.</li>
          <li>Open a console with the terminal button on each PC and type ip address 192.0.2.10 255.255.255.0</li>
          <li>Give the second PC 192.0.2.20, then type ping 192.0.2.10</li>
        </ol>
        <p className="mt-3 text-zinc-400">Or open Tools, then Guided labs, for step-by-step exercises with checking.</p>
      </div>
    </div>
  );
}
