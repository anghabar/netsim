import { useEffect } from 'react';
import { useReactFlow } from 'reactflow';
import { markMapMoved, requestMapFit } from '../utils/mapView';
import { useNetworkStore } from '../store/useNetworkStore';

interface HotkeysProps {
    onAddSwitch: () => void;
}

export default function Hotkeys({ onAddSwitch }: HotkeysProps) {
    const rf = useReactFlow();

    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            const typing = (() => {
                const target = e.target as HTMLElement;
                return ['INPUT', 'TEXTAREA'].includes(target.tagName) || target.isContentEditable;
            })();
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
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, [rf, onAddSwitch]);

    return null;
}
