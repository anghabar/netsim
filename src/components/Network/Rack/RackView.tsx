import { useCallback, useEffect, useRef, useState } from 'react';
import { useNetworkStore } from '../../../store/useNetworkStore';
import { UiIcon } from '../../UI/Icon';
import { DeviceFaceplate } from './DeviceFaceplate';
import { DeviceSprite } from '../../UI/DeviceSprite';

export const RackView = () => {
    // @ts-ignore
    const devices = useNetworkStore(s => s.devices);

    // On a narrow window part of the rack is off to the right: say so until the end is reached.
    const scroller = useRef<HTMLDivElement>(null);
    const [more, setMore] = useState(false);
    const measure = useCallback(() => {
        const box = scroller.current;
        if (box) setMore(box.scrollLeft + box.clientWidth < box.scrollWidth - 4);
    }, []);
    useEffect(() => {
        measure();
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, [measure, devices.length]);

    // Fills the view and scrolls. The frame is as tall as its 42 units of 40 px. It is centred by
    // its margins, so that on a narrow window it scrolls sideways from its left edge instead of
    // being cut on both sides.
    return (
        <>
        <div ref={scroller} onScroll={measure} tabIndex={0} role="region" aria-label="Rack" className="absolute inset-0 bg-floor flex items-start px-4 md:px-8 pt-12 pb-16 overflow-auto">
            <div className="w-[800px] mx-auto bg-panel border-x-[12px] border-line relative shrink-0 min-h-[1680px] flex flex-col pt-4 outline outline-1 outline-line-strong">
                {/* Rack Top Header */}
                <div className="absolute -top-7 -left-4 -right-4 h-7 bg-panel border border-line-strong flex items-center justify-center">
                    <span className="text-[12px] text-fg font-mono font-bold tracking-widest">NETSIM RACK UNIT 01</span>
                </div>

                {/* Empty U markers background */}
                <div className="absolute inset-0 pointer-events-none flex flex-col" style={{ backgroundSize: '100% 40px' }}>
                    {Array.from({ length: 42 }).map((_, i) => (
                        <div key={i} className="h-[40px] border-b border-line w-full flex items-center px-2">
                            <span className="text-dim text-xs font-mono">{42 - i}U</span>
                            <span className="ml-auto text-dim text-xs font-mono">{42 - i}U</span>
                        </div>
                    ))}
                </div>

                {/* Devices Stack */}
                <div className="z-10 flex flex-col gap-[2px] px-1 pt-6 pb-4">
                    {devices.length === 0 && (
                        <div className="px mx-auto mt-24 flex max-w-sm flex-col items-center gap-3 p-5 text-center">
                            <DeviceSprite kind="switch" />
                            <p>Rack is empty. Add devices to the topology first.</p>
                        </div>
                    )}

                    {devices.map((device: any) => (
                        <div key={device.id} className="w-full">
                            <DeviceFaceplate device={device} />
                        </div>
                    ))}
                </div>
            </div>
        </div>
        {more && (
            <p className="px pointer-events-none absolute bottom-2 right-2 z-20 flex items-center gap-1 px-3 py-1 text-[13px]">
                Scroll sideways to see the whole rack <UiIcon name="right" />
            </p>
        )}
        </>
    );
};
