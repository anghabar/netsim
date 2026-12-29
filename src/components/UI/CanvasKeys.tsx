import { useEffect } from 'react';
import { handleCanvasKeyDown } from '../../utils/canvasKeys';

interface CanvasKeysProps {
  nodes: ReadonlyArray<{ id: string; position: { x: number; y: number } }>;
  onPickDevice: (id: string) => void;
  onOpenConsole: (id: string) => void;
}

/** Arrow keys move between device cards. Enter on a card opens its console. */
export function CanvasKeys({ nodes, onPickDevice, onOpenConsole }: CanvasKeysProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      handleCanvasKeyDown(
        event,
        nodes,
        onPickDevice,
        onOpenConsole,
        (id) => {
          const element = document.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"]`);
          if (element instanceof HTMLElement) element.focus();
        },
        document.querySelector('[aria-modal="true"]') !== null,
      );
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [nodes, onPickDevice, onOpenConsole]);

  return null;
}
