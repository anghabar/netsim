import { useEffect, useRef } from 'react';
import { handleCanvasKeyDown } from '../../utils/canvasKeys';
import { useNetworkStore } from '../../store/useNetworkStore';

interface CanvasKeysProps {
  nodes: ReadonlyArray<{ id: string; position: { x: number; y: number } }>;
  onPickDevice: (id: string) => void;
  onOpenConsole: (id: string) => void;
}

function focusDevice(id: string): void {
  const element = document.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"]`);
  if (element instanceof HTMLElement) element.focus({ preventScroll: true });
}

/** Arrow keys move between device cards. Enter on a card opens its console. */
export function CanvasKeys({ nodes, onPickDevice, onOpenConsole }: CanvasKeysProps) {
  const openConsoleIds = useNetworkStore((state) => state.openConsoleIds);
  const seen = useRef<string[] | null>(null);

  useEffect(() => {
    const previous = seen.current;
    seen.current = openConsoleIds;
    if (previous === null) return;
    const closed = previous.filter((id) => !openConsoleIds.includes(id));
    const id = closed[closed.length - 1];
    if (id) focusDevice(id);
  }, [openConsoleIds]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      handleCanvasKeyDown(
        event,
        nodes,
        onPickDevice,
        onOpenConsole,
        focusDevice,
        document.querySelector('[aria-modal="true"]') !== null,
      );
      const target = event.target;
      if (
        (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown')
        && target instanceof Element
        && target.closest('.react-flow__nodesselection-rect, .react-flow__nodesselection')
      ) {
        window.setTimeout(() => {
          const rect = document.querySelector('.react-flow__nodesselection-rect');
          if (rect instanceof HTMLElement) rect.focus({ preventScroll: true });
        }, 0);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [nodes, onPickDevice, onOpenConsole]);

  return null;
}
