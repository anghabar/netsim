import { useEffect } from 'react';
import { enterOpensConsole, isArrowKey, nextDevice, type CanvasDevice } from '../../utils/canvasKeys';

interface CanvasKeysProps {
  nodes: ReadonlyArray<{ id: string; position: { x: number; y: number } }>;
  onPickDevice: (id: string) => void;
  onOpenConsole: (id: string) => void;
}

const typing = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
};

/** Arrow keys move between device cards. Enter on a card opens its console. */
export function CanvasKeys({ nodes, onPickDevice, onOpenConsole }: CanvasKeysProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (typing(event.target)) return;
      if (document.querySelector('[aria-modal="true"]')) return;

      const target = event.target instanceof Element ? event.target : null;
      const card = target?.closest('.react-flow__node') as HTMLElement | null;
      const devices: CanvasDevice[] = nodes.map((node) => ({ id: node.id, x: node.position.x, y: node.position.y }));

      if (isArrowKey(event.key)) {
        const next = nextDevice(devices, card?.dataset.id ?? null, event.key);
        if (!next) return;
        event.preventDefault();
        event.stopPropagation();
        onPickDevice(next);
        const element = document.querySelector(`.react-flow__node[data-id="${CSS.escape(next)}"]`);
        if (element instanceof HTMLElement) element.focus();
        return;
      }

      const onCard = card !== null && target === card;
      if (enterOpensConsole(event.key, onCard) && card?.dataset.id) {
        event.preventDefault();
        onPickDevice(card.dataset.id);
        onOpenConsole(card.dataset.id);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [nodes, onPickDevice, onOpenConsole]);

  return null;
}
