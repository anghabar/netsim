import { useEffect, useRef } from 'react';
import { useReactFlow } from 'reactflow';
import { markMapMoved, requestMapFit } from '../utils/mapView';
import { createArrowMove } from '../utils/arrowMove';
import { isTextEntry, mapHistoryKeysAllowed } from '../utils/mapKeys';
import { useNetworkStore } from '../store/useNetworkStore';

interface HotkeysProps {
    onAddSwitch: () => void;
}

const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export default function Hotkeys({ onAddSwitch }: HotkeysProps) {
    const rf = useReactFlow();
    // The page renders again while a key is held, with new props. The listeners are attached once,
    // so the move in progress and the last press last as long as the component, and read these.
    const latest = useRef({ rf, onAddSwitch });

    useEffect(() => {
        latest.current = { rf, onAddSwitch };
    });

    useEffect(() => {
        const arrowMove = createArrowMove(
            (ids) => useNetworkStore.getState().beginMapMove(ids),
            () => useNetworkStore.getState().endMapMove(),
        );
        const selectedIds = () => latest.current.rf.getNodes().filter((node) => node.selected).map((node) => node.id);
        // In the capture phase, so the starting place is read before the map moves the card.
        const onArrowDown = (e: KeyboardEvent) => {
            if (ARROWS.has(e.key) && !isTextEntry(e.target)) arrowMove.press(selectedIds());
        };
        // A press on text that cannot take the focus leaves it on the body, so remember where it was.
        let pressed: EventTarget | null = null;
        const onPointerDown = (e: PointerEvent) => { pressed = e.target; };
        const onKeyDown = (e: KeyboardEvent) => {
            const command = e.ctrlKey || e.metaKey;
            if (command && !e.shiftKey && e.key.toLowerCase() === 'z') {
                if (!mapHistoryKeysAllowed(e.target, pressed)) return;
                e.preventDefault();
                useNetworkStore.getState().undoMap();
            } else if (command && e.key.toLowerCase() === 'y') {
                if (!mapHistoryKeysAllowed(e.target, pressed)) return;
                e.preventDefault();
                useNetworkStore.getState().redoMap();
            } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 's') {
                e.preventDefault();
                latest.current.onAddSwitch();
            } else if (e.ctrlKey && e.key === '0') {
                e.preventDefault();
                requestMapFit();
            } else if (e.ctrlKey && e.key === '=') {
                e.preventDefault();
                markMapMoved();
                latest.current.rf.zoomIn();
            } else if (e.ctrlKey && e.key === '-') {
                e.preventDefault();
                markMapMoved();
                latest.current.rf.zoomOut();
            } else if (e.ctrlKey && e.key.toLowerCase() === 'a') {
                const target = e.target as HTMLElement;
                if (['INPUT', 'TEXTAREA'].includes(target.tagName) || target.isContentEditable) return;

                e.preventDefault();
                latest.current.rf.setNodes(nds => nds.map(n => ({ ...n, selected: true })));
                latest.current.rf.setEdges(eds => eds.map(e => ({ ...e, selected: true })));
            }
        };
        const onKeyUp = (e: KeyboardEvent) => {
            if (ARROWS.has(e.key)) arrowMove.release();
        };
        // The key-up may never reach the page when focus leaves the window or the page is hidden.
        const onBlur = () => arrowMove.blur();
        const onVisibility = () => { if (document.visibilityState === 'hidden') arrowMove.blur(); };
        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('keydown', onArrowDown, true);
        window.addEventListener('pointerdown', onPointerDown, true);
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        window.addEventListener('blur', onBlur);
        return () => {
            window.removeEventListener('keydown', onArrowDown, true);
            window.removeEventListener('pointerdown', onPointerDown, true);
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
            window.removeEventListener('blur', onBlur);
            document.removeEventListener('visibilitychange', onVisibility);
            // A move still open when the map goes is recorded, not lost.
            arrowMove.blur();
        };
    }, []);

    return null;
}
