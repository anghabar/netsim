import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { EmptyCanvasHint } from '../components/UI/EmptyCanvasHint';
import { getActiveLab, setActiveLab } from '../features/guided-labs/domain/activeLab';
import { LAB_LISTINGS, type LabFetcher } from '../features/guided-labs/domain/catalog';
import { saveActiveLab } from '../features/guided-labs/domain/progress';
import { openFirstGuidedLab } from '../features/guided-labs/openFirstLab';
import { useNetworkStore } from '../store/useNetworkStore';
import { deviceFactory } from '../store/slices/createTopologySlice';
import { readLabText, typeCommands } from './features/guided-labs/fixtures';

const labFetcher: LabFetcher = async (url) => {
  const id = url.split('/').pop()?.replace(/\.json$/, '') ?? '';
  try {
    const text = readLabText(id);
    return { ok: true, text: async () => text };
  } catch {
    return { ok: false, text: async () => '' };
  }
};

afterEach(() => {
  const state = useNetworkStore.getState();
  setActiveLab(null);
  saveActiveLab(state.runtime.storage, null);
  state.closeToolPanel();
  state.replaceTopology({ devices: [], cables: [] });
});

describe('open the first lab of the list', () => {
  it('loads the first lab of the list, not VLANs and trunking', async () => {
    const first = LAB_LISTINGS[0];
    expect(first.id).toBe('two-pcs-one-switch');
    const html = renderToStaticMarkup(createElement(EmptyCanvasHint));
    expect(html).toContain(`data-lab="${first.id}"`);
    expect(html).not.toContain('data-lab="vlans-and-trunks"');

    const requested: string[] = [];
    const fetcher: LabFetcher = async (url, init) => {
      requested.push(url);
      return labFetcher(url, init);
    };
    const opened = await openFirstGuidedLab(fetcher, '/');
    expect(opened).toBe(true);
    expect(requested.some((url) => url.endsWith(`/labs/${first.id}.json`))).toBe(true);
    expect(requested.some((url) => url.endsWith('/labs/vlans-and-trunks.json'))).toBe(false);
    expect(getActiveLab()?.id).toBe(first.id);
  });
});

describe('PC help', () => {
  it('lists ip set and only commands the PC accepts', async () => {
    const pc = deviceFactory('PC', { x: 0, y: 0 });
    const help = (await typeCommands({ devices: [pc], cables: [] }, pc.hostname, ['?'])).join('\n');
    expect(help).toMatch(/ip set/);

    const listed = help
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.endsWith('?') && !/^Commands on this PC:?$/i.test(line));
    expect(listed.length).toBeGreaterThan(0);

    const typed: Record<string, string> = {
      'ip set': 'ip set 192.0.2.10 24',
      ipconfig: 'ipconfig',
      ping: 'ping 192.0.2.10',
      traceroute: 'traceroute 192.0.2.10',
      'ip route': 'ip route add default via 192.0.2.1',
      'ip address': 'ip address 192.0.2.10 255.255.255.0',
    };

    for (const line of listed) {
      const key = Object.keys(typed).find((name) => line.startsWith(name));
      expect(key, line).toBeTruthy();
      const fresh = deviceFactory('PC', { x: 0, y: 0 });
      const output = (await typeCommands({ devices: [fresh], cables: [] }, fresh.hostname, [typed[key!]])).join('\n');
      expect(output, line).not.toMatch(/Unrecognized command/);
    }
  });
});
