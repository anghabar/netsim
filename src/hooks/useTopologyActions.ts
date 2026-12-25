import { deleteCables } from '../store/undoableDelete';
import { useCallback, useMemo } from 'react';
import { useAuthStore } from '../store/useAuthStore';
import { useNetworkStore } from '../store/useNetworkStore';
import { useDeviceCatalogStore } from '../store/useDeviceCatalogStore';
import { useUiStore } from '../store/useUiStore';
import { freePosition } from '../utils/topology/freePosition';
import { withLineState } from '../utils/linkState';

export function useTopologyActions() {
    const {
        devices, cables, activeTrafficParams,
        updateDevicePosition, addDevice, openConsole
    } = useNetworkStore();
    const { models } = useDeviceCatalogStore();
    const { role } = useAuthStore();
    const { addToast } = useUiStore();

    // What the map draws: a port cabled to a shut down port reads as down.
    const drawn = useMemo(() => devices.map((d) => withLineState(d, devices, cables)), [devices, cables]);

    const edges = useMemo(() => cables.map(c => {
        const sd = devices.find(d => d.id === c.sourceDeviceId);
        const td = devices.find(d => d.id === c.targetDeviceId);
        const sp = sd?.ports.find(p => p.id === c.sourcePortId);
        const tp = td?.ports.find(p => p.id === c.targetPortId);
        const trunkId = c.trunkId ?? ((sp?.ethTrunkId && sp.ethTrunkId === tp?.ethTrunkId) ? sp.ethTrunkId : undefined);

        let trunkState: 'ok' | 'partial' | undefined = undefined;
        if (trunkId !== undefined) {
            const t1 = sd?.ethTrunks?.find(t => t.id === trunkId && t.enabled);
            const t2 = td?.ethTrunks?.find(t => t.id === trunkId && t.enabled);
            const upPorts = sp?.status === 'up' && tp?.status === 'up';
            const m1 = t1?.mode || 'static';
            const m2 = t2?.mode || 'static';
            const lacpOk = m1 === 'static' || m2 === 'static' || m1 === 'active' || m2 === 'active';
            trunkState = t1 && t2 && upPorts && lacpOk ? 'ok' : 'partial';
        }

        const trafficActive = activeTrafficParams.includes(c.id) || (sd?.ospfEnabled && td?.ospfEnabled);
        const label = sp && tp ? `${sp.name} ↔ ${tp.name}` : undefined;

        return {
            id: c.id,
            source: c.sourceDeviceId,
            target: c.targetDeviceId,
            sourceHandle: `${c.sourcePortId}-s`, // Use handle ID suffix to match NetworkNode
            targetHandle: `${c.targetPortId}-t`,
            type: 'smart',
            // A press on a cable that moves a little is a press, not the start of a map drag.
            className: 'nopan',
            data: {
                type: c.type,
                trunkId,
                trunkState,
                trafficActive,
                label,
                sourcePortName: sp?.name || '?',
                targetPortName: tp?.name || '?'
            },
            zIndex: 1000
        };
    }), [cables, devices, activeTrafficParams]);

    const onEdgeDoubleClick = useCallback((_: any, edge: any) => {
        deleteCables([edge.id]);
    }, []);

    const onNodesChange = useCallback((nds: any[]) => {
        nds.forEach(n => {
            if (n.type === 'position' && n.position) {
                updateDevicePosition(n.id, n.position);
            }
        });
    }, [updateDevicePosition]);

    const handleAddDevice = useCallback((modelId: string, position?: { x: number; y: number }) => {
        const model = (models || []).find(m => m.model === modelId);
        if (!model) return;

        if (role === 'basic' && devices.length >= 5) {
            addToast('Limit of 5 nodes for Basic plans reached', 'error');
            return;
        }

        addDevice(model.model, position ?? freePosition(devices.map((d) => d.position)));

        addToast(`${model.displayName} added to the topology`, 'success', {
            key: 'device-added',
            many: (count) => `${count} devices added`,
        });
    }, [models, devices, role, addDevice, addToast]);

    const handleOpenDeviceConsole = useCallback((deviceId: string) => {
        openConsole(deviceId);
    }, [openConsole]);

    return {
        edges,
        onEdgeDoubleClick,
        onNodesChange,
        handleAddDevice,
        handleOpenDeviceConsole,
        devices: drawn
    };
}
