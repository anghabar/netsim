import { NetworkDevice } from '../../../types/NetworkTypes';
import { useNetworkStore } from '../../../store/useNetworkStore';
import { deviceKind } from '../../../utils/deviceLook';
import { faceplatePorts } from './faceplatePorts';

const PLATE = {
  router: 'bg-raised',
  switch: 'bg-raised',
  pc: 'bg-raised',
  ap: 'bg-raised',
  phone: 'bg-raised',
} as const;

export const DeviceFaceplate = ({ device }: { device: NetworkDevice }) => {
    // Determine port count - simplified logic based on model
    const isRouter = device.vendor === 'Router' || device.model.includes('Router') || device.model.includes('AR') || device.model.includes('ISR');
    const isPC = device.model === 'PC';
    const isSwitch = !isRouter && !isPC;

    // Get connection status from store
    const cables = useNetworkStore(s => s.cables);
    const devices = useNetworkStore(s => s.devices);
    const slots = isRouter ? 2 : isSwitch ? 24 : 1;
    const ports = faceplatePorts(device, cables, slots, devices).map(({ port, linked }) => ({ name: port.name, type: 'rj45', linked }));
    if (!isPC) ports.push({ name: 'Console', type: 'console', linked: false });

    return (
        <div className={`relative w-full h-[78px] ${PLATE[deviceKind(device)]} text-fg border border-line-strong flex items-center px-6`}>
            {/* Rack Ears, each with two screws */}
            {['left-0 border-r', 'right-0 border-l'].map((side) => (
                <div key={side} className={`absolute top-0 bottom-0 w-4 bg-panel border-line-strong flex flex-col justify-center items-center gap-4 ${side}`}>
                    <div className="w-2 h-2 bg-line-strong"></div>
                    <div className="w-2 h-2 bg-line-strong"></div>
                </div>
            ))}

            {/* Device Info */}
            <div className="flex flex-col w-32 mr-8">
                <span className="font-bold text-[11px] uppercase tracking-widest">{device.vendor}</span>
                <span className="font-mono font-bold text-sm truncate">{device.hostname}</span>
                <div className="flex gap-1 mt-1">
                    <div className="w-2 h-2 bg-green border border-line-strong" title="PWR"></div>
                    <div className="w-2 h-2 bg-green border border-line-strong" title="SYS"></div>
                </div>
            </div>

            {/* Ports Grid */}
            <div className="flex-1 flex flex-wrap gap-x-1 gap-y-1 justify-start items-center h-full py-1">
                {ports.map((port, idx) => {
                    const isConsole = port.type === 'console';

                    return (
                        <div key={idx} className="flex flex-col items-center group relative cursor-help">
                            {/* Light on top: a full bar with a link, a thin line without */}
                            {!isConsole && (
                                <div className={`w-3 mb-0.5 border-line-strong ${port.linked ? 'h-1.5 bg-green border' : 'h-0 border-b'}`}></div>
                            )}

                            {/* Port Socket: a plug is seated in a linked one */}
                            <div className={`bg-screen relative border border-line-strong ${isConsole ? 'w-8 h-4' : 'w-7 h-4'}`}>
                                {!isConsole && (
                                    <div className={`absolute ${port.linked ? 'inset-1 bg-green' : 'left-1.5 right-1.5 top-0.5 h-0.5 bg-mauve'}`}></div>
                                )}
                                {isConsole && <div className="absolute inset-x-2 top-1.5 h-1 bg-orange"></div>}
                            </div>

                            {/* Label */}
                            <span className="text-[10px] text-cream opacity-0 group-hover:opacity-100 absolute -bottom-3 bg-ink px-1 z-10 whitespace-nowrap font-mono">
                                {port.name}
                            </span>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};
