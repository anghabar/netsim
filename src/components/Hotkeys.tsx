import { useEffect } from 'react';
import { useReactFlow } from 'reactflow';
import { markMapMoved, requestMapFit } from '../utils/mapView';
import { useNetworkStore } from '../store/useNetworkStore';

interface HotkeysProps {
    onAddSwitch: () => void;
}

const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export default function Hotkeys({ onAddSwitch }: HotkeysProps) {
    const rf = useReactFlow();

    useEffect(() => {
        let moving = false;
        const selectedIds = () => rf.getNodes().filter((node) => node.selected).map((node) => node.id);
        const onKeyDown = (e: KeyboardEvent) => {
            const typing = (() => {
                const target = e.target as HTMLElement;
                return ['INPUT', 'TEXTAREA'].includes(target.tagName) || target.isContentEditable;
            })();
            if (!typing && ARROWS.has(e.key)) {
                const ids = selectedIds();
                if (ids.length > 0 && !moving) {
                    moving = true;
                    useNetworkStore.getState().beginMapMove(ids);
                }
            }
            const command = e.ctrlKey || e.metaKey;
            if (command && !e.shiftKey && e.key.toLowerCase() === 'z') {
                if (typing) return;
                e.preventDefault();
                useNetworkStore.getState().undoMap();
            } else if (command && e.key.toLowerCase() === 'y') {
                if (typing) return;
                e.preventDefault();
                useNetworkStore.getState().redoMap();
            } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 's') {
                e.preventDefault();
                onAddSwitch();
            } else if (e.ctrlKey && e.key === '0') {
                e.preventDefault();
                requestMapFit();
            } else if (e.ctrlKey && e.key === '=') {
                e.preventDefault();
                markMapMoved();
                rf.zoomIn();
            } else if (e.ctrlKey && e.key === '-') {
                e.preventDefault();
                markMapMoved();
                rf.zoomOut();
            } else if (e.ctrlKey && e.key.toLowerCase() === 'a') {
                const target = e.target as HTMLElement;
                if (['INPUT', 'TEXTAREA'].includes(target.tagName) || target.isContentEditable) return;

                e.preventDefault();
                rf.setNodes(nds => nds.map(n => ({ ...n, selected: true })));
                rf.setEdges(eds => eds.map(e => ({ ...e, selected: true })));
            }
        };
        const onKeyUp = (e: KeyboardEvent) => {
            if (!moving || !ARROWS.has(e.key)) return;
            moving = false;
            useNetworkStore.getState().endMapMove();
        };
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
        };
    }, [rf, onAddSwitch]);

    return null;
}
