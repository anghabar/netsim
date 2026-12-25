import { useNetworkStore } from '../store/useNetworkStore';
import { useUiStore } from '../store/useUiStore';

/**
 * A device picked on the map: the Inspector shows it. It runs on every click, not only when the
 * selection changes, because a console opened in between has moved the Inspector elsewhere.
 */
export function pickDevice(id: string): void {
  // A new object each time, so the same device picked again is followed again.
  useUiStore.setState({ picked: { id } });
  // A port chosen on another device no longer holds the Inspector.
  const port = useNetworkStore.getState().selectedPort;
  if (port && port.deviceId !== id) useNetworkStore.setState({ selectedPort: null });
}
