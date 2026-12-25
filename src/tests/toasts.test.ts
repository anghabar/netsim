import { beforeEach, describe, expect, it } from 'vitest';
import { useUiStore } from '../store/useUiStore';

const added = { key: 'device-added', many: (count: number) => `${count} devices added` };
const messages = () => useUiStore.getState().toasts.map((toast) => toast.message);

describe('notices', () => {
  beforeEach(() => useUiStore.setState({ toasts: [] }));

  it('counts devices added one after another in a single notice', () => {
    const { addToast } = useUiStore.getState();
    addToast('PC Client added to the topology', 'success', added);
    expect(messages()).toEqual(['PC Client added to the topology']);
    addToast('PC Client added to the topology', 'success', added);
    addToast('VoIP Phone added to the topology', 'success', added);
    expect(messages()).toEqual(['3 devices added']);
  });

  it('keeps an error over a milder notice', () => {
    const { addToast } = useUiStore.getState();
    addToast('The network could not be saved', 'error');
    addToast('PC Client added to the topology', 'success', added);
    expect(messages()).toEqual(['The network could not be saved']);
  });

  it('keeps a notice with a button for its whole time', () => {
    const { addToast } = useUiStore.getState();
    addToast('SW1 deleted', 'info', undefined, { label: 'Undo', run: () => undefined });
    addToast('Config copied to clipboard', 'success');
    expect(messages()).toEqual(['SW1 deleted']);
    addToast('The network could not be saved', 'error');
    expect(messages()).toEqual(['SW1 deleted', 'The network could not be saved']);
  });
});
