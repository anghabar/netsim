import { NetworkDevice, NetworkCable } from '../../types/NetworkTypes';

interface ContainerlabTopology {
    name: string;
    topology: {
        nodes: Record<string, any>;
        links: { endpoints: string[] }[];
    };
}

const getDefaultKind = (vendor: string): string => {
    switch (vendor.toLowerCase()) {
        case 'cisco': return 'ceos';
        case 'huawei': return 'vr-sros'; // Nokia as placeholder or maybe a huawei generic?
        case 'arista': return 'ceos';
        case 'juniper': return 'vr-vmx';
        case 'pc': return 'linux';
        default: return 'linux';
    }
};

const getDefaultImage = (vendor: string): string => {
    switch (vendor.toLowerCase()) {
        case 'cisco': return 'ceos:4.32.0F';
        case 'huawei': return 'vr-sros:latest';
        case 'pc': return 'ghcr.io/hellt/network-multitool';
        default: return 'alpine:latest';
    }
};

const sanitizeName = (name: string): string => {
    return name.replace(/[^a-zA-Z0-9_-]/g, '_');
};

const mapPortName = (portLabel: string, _kind: string): string => {
    // Simple heuristic: 
    // If it's Linux, use generic naming or sanitized version
    // If it's a NOS, they usually handle standard names or map ethX to them

    // Convert "GigabitEthernet0/0/1" to "eth1" based on logic? 
    // Hard without knowing the specific interface mapping of every image.
    // Fallback: Sanitize slashes to dashes for compatibility
    return portLabel.replace(/\//g, '-').replace(/\s+/g, '');
};

/** A function that returns `base`, or `base_2`, `base_3`... so that it never returns a name twice. */
const uniqueNames = (): ((base: string) => string) => {
    const used = new Set<string>();
    return (base) => {
        let candidate = base;
        for (let n = 2; used.has(candidate); n += 1) candidate = `${base}_${n}`;
        used.add(candidate);
        return candidate;
    };
};

export const generateContainerlabConfig = (
    name: string,
    devices: NetworkDevice[],
    cables: NetworkCable[]
): string => {
    const clab: ContainerlabTopology = {
        name: name || 'netsim-topology',
        topology: {
            // No prototype: a device may be called "__proto__".
            nodes: Object.create(null) as Record<string, any>,
            links: []
        }
    };

    // Every node and port gets its final name before any link is written.
    const nodeName = uniqueNames();
    const nodeNames = new Map<string, string>();
    const portNames = new Map<string, Map<string, string>>();

    // Process Nodes
    devices.forEach(dev => {
        const safeName = nodeName(sanitizeName(dev.hostname));
        nodeNames.set(dev.id, safeName);
        const portName = uniqueNames();

        // Use containerlab config or defaults
        const kind = dev.containerlab?.kind || getDefaultKind(dev.vendor);
        const image = dev.containerlab?.image || getDefaultImage(dev.vendor);
        portNames.set(dev.id, new Map(dev.ports.map(p => [p.id, portName(mapPortName(p.name, kind))])));

        const nodeConfig: any = {
            kind,
            image,
        };

        // Mounts and environment variables are never written: the app has no input
        // for them, so they could only come from data the user did not type.
        if (dev.containerlab?.cmd) nodeConfig.cmd = dev.containerlab.cmd;

        clab.topology.nodes[safeName] = nodeConfig;
    });

    // Process Links
    cables.forEach(cable => {
        const srcName = nodeNames.get(cable.sourceDeviceId);
        const dstName = nodeNames.get(cable.targetDeviceId);
        const srcPort = portNames.get(cable.sourceDeviceId)?.get(cable.sourcePortId);
        const dstPort = portNames.get(cable.targetDeviceId)?.get(cable.targetPortId);

        if (srcName !== undefined && dstName !== undefined && srcPort !== undefined && dstPort !== undefined) {
            clab.topology.links.push({
                endpoints: [`${srcName}:${srcPort}`, `${dstName}:${dstPort}`]
            });
        }
    });

    // JSON is valid YAML, and it quotes every value: no name or setting can add a key.
    return `${JSON.stringify(clab, null, 2)}\n`;
};
