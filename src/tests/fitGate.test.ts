import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFitGate } from '../utils/fitGate';

describe('the map moving by itself', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const gate = () => {
    const run = vi.fn();
    return { run, fit: createFitGate(450) };
  };

  it('happens once the panel has settled', () => {
    const { run, fit } = gate();
    fit.schedule(run);
    vi.advanceTimersByTime(449);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('is dropped by a press, also one let go before it was due', () => {
    const { run, fit } = gate();
    fit.schedule(run);
    vi.advanceTimersByTime(100);
    fit.press(1);
    fit.release(1);
    vi.advanceTimersByTime(1000);
    expect(run).not.toHaveBeenCalled();
  });

  it('is dropped by a zoom', () => {
    const { run, fit } = gate();
    fit.schedule(run);
    fit.touched();
    vi.advanceTimersByTime(1000);
    expect(run).not.toHaveBeenCalled();
  });

  it('waits for the pointer to be let go when it has new devices to show', () => {
    const { run, fit } = gate();
    fit.press(1);
    fit.schedule(run, true);
    fit.schedule(run);
    vi.advanceTimersByTime(1000);
    expect(run).not.toHaveBeenCalled();
    fit.release(1);
    vi.advanceTimersByTime(450);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('does not wait for a pointer that was pressed before a panel changed and let go', () => {
    const { run, fit } = gate();
    fit.press(1);
    fit.release(1);
    fit.schedule(run);
    vi.advanceTimersByTime(450);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
