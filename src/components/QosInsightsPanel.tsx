import { useMemo } from 'react';
import { useNetworkStore } from '../store/useNetworkStore';

export function QosInsightsPanel() {
  const devices = useNetworkStore(state => state.devices);

  const latestEntry = useMemo(() => {
    const entries = devices.flatMap(device => (device.qosHistory || []).map(entry => ({
      entry,
      device
    })));
    if (!entries.length) return null;
    entries.sort((a, b) => b.entry.timestamp - a.entry.timestamp);
    return entries[0];
  }, [devices]);

  if (!latestEntry) {
    return (
      <div className="text-[13px] text-dim">
        Nothing new in QoS: run `qos limit`/`qos shape` and generate traffic to see events here.
      </div>
    );
  }

  const { entry, device } = latestEntry;
  const time = new Date(entry.timestamp).toLocaleTimeString();

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[13px] text-dim">
        <span>QoS Insights</span>
        <span className="text-[13px] text-dim">{time}</span>
      </div>
      <div className="rounded-2xl border border-line bg-raised p-3 space-y-1">
        <div className="text-[13px] text-fg font-semibold">{device.hostname}</div>
        <div className="text-[13px] text-dim">Port {entry.portName}</div>
        <div className="text-[13px] text-ok font-mono ">{entry.note || 'No recent events'}</div>
      </div>
    </div>
  );
}
