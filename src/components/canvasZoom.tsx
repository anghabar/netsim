import { useEffect } from 'react';
import { useStore } from 'reactflow';
import { useSettledZoomStore } from './settledZoomStore';

/** Time without a new zoom before the sizes that depend on it are worked out again. */
const SETTLE_MS = 180;

/**
 * Line widths, the console button and the cable names keep one size on screen.
 * Recalculating them on every step of the wheel made zooming slow with many
 * devices, so they follow the zoom once it stops. Mounted once, inside the map.
 */
export function SettleZoom() {
  const zoom = useStore((state) => Math.max(0.1, Math.round(state.transform[2] * 20) / 20));
  const settle = useSettledZoomStore((state) => state.settle);
  useEffect(() => {
    const timer = window.setTimeout(() => settle(zoom), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [zoom, settle]);
  return null;
}
