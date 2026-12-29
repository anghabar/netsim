/** Role and state of the selected port, as the Inspector prints them. */
export function PortStpStatus({ role, state }: { role: string; state: string }) {
  return (
    <>
      <dl className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-line pb-2">
        <dt className="text-[13px] font-bold text-dim">Spanning tree role</dt>
        <dd className="select-text font-mono text-[14px] text-fg">{role}</dd>
      </dl>
      <dl className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-line pb-2">
        <dt className="text-[13px] font-bold text-dim">Spanning tree state</dt>
        <dd className="select-text font-mono text-[14px] text-fg">{state}</dd>
      </dl>
    </>
  );
}
