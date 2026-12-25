
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PingCommand } from '../../../store/slices/cli/commands/pc/PingCommand';
import { createMockContext, createMockDevice } from '../testUtils';
import { NetworkDevice } from '../../../types/NetworkTypes';

// Mock dependencies
vi.mock('../../../store/slices/cli/validators/index', () => ({
    validateArgumentCount: vi.fn((_args, _min, _max) => ({ valid: true })), // Simplified for main test
    validateIpAddress: vi.fn((_ip) => ({ valid: true }))
}));

describe('PingCommand', () => {
    let command: PingCommand;
    let sourceDevice: NetworkDevice;
    let targetDevice: NetworkDevice;

    beforeEach(() => {
        command = new PingCommand();
        sourceDevice = createMockDevice({ id: 'pc1', vendor: 'PC', model: 'PC' });
        sourceDevice.ports[0].config.ipAddress = '192.168.1.2';

        targetDevice = createMockDevice({ id: 'pc2', vendor: 'PC', model: 'PC' });
        targetDevice.ports[0].config.ipAddress = '192.168.1.3';
    });

    it('should handle PCs, switches and routers', () => {
        const pcContext = createMockContext(sourceDevice, 'ping 1.1.1.1');
        expect(command.canHandle(pcContext)).toBe(true);

        const routerDevice = createMockDevice({ vendor: 'Huawei', model: 'Router-AR2200' });
        const routerContext = createMockContext(routerDevice, 'ping 1.1.1.1');
        expect(command.canHandle(routerContext)).toBe(true);
    });

    it('should return error if target unreachable (no route)', () => {
        const context = createMockContext(sourceDevice, 'ping 192.168.1.3', [sourceDevice, targetDevice]);

        const result = command.execute(context);
        expect(result.output[1]).toContain('Request time out');
    });

    it('should survive if target does not exist', () => {
        const context = createMockContext(sourceDevice, 'ping 10.0.0.99', [sourceDevice]);
        const result = command.execute(context);
        expect(result.output[1]).toContain('Host unreachable');
    });

    it('should successfully ping reachable target', () => {
        sourceDevice.ports[0].config.subnetMask = 24;
        targetDevice.ports[0].config.subnetMask = 24;
        const context = createMockContext(sourceDevice, 'ping 192.168.1.3', [sourceDevice, targetDevice], [{
            id: 'cable-1',
            type: 'copper',
            sourceDeviceId: 'pc1',
            sourcePortId: 'port-1',
            targetDeviceId: 'pc2',
            targetPortId: 'port-1',
        }]);

        const result = command.execute(context);

        expect(result.output.length).toBeGreaterThan(2);
        expect(result.output[0]).toContain('PING 192.168.1.3');
        expect(result.output[1]).toContain('Reply from 192.168.1.3');

        // Check highlight traffic was called
        expect(context.highlightTraffic).toHaveBeenCalled();
    });
});
