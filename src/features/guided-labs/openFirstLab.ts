import { useNetworkStore } from '../../store/useNetworkStore';
import { setActiveLab } from './domain/activeLab';
import { LAB_LISTINGS, loadGuidedLab, type LabFetcher, type LabListing } from './domain/catalog';
import { saveActiveLab } from './domain/progress';
import { buildGuidedLabTopology } from './domain/setup';

/** The lab the empty canvas opens. Named by id, so a change in list order does not change it. */
export const FIRST_GUIDED_LAB_ID = 'vlans-and-trunks';

const browserFetch: LabFetcher = (url, init) => fetch(url, init);

/**
 * Loads the first guided lab onto the canvas and leaves the labs panel open.
 * Opening the panel again is safe: if it is already open it stays open.
 */
export async function openFirstGuidedLab(
  fetcher: LabFetcher = browserFetch,
  baseUrl: string = import.meta.env.BASE_URL,
  listings: readonly LabListing[] = LAB_LISTINGS,
): Promise<boolean> {
  const state = useNetworkStore.getState();
  const loaded = await loadGuidedLab(FIRST_GUIDED_LAB_ID, fetcher, baseUrl, listings);
  if (!loaded.ok) {
    state.openToolPanel('guided-labs');
    return false;
  }
  const built = buildGuidedLabTopology(loaded.value, { ids: state.runtime.ids, random: state.runtime.random });
  if (!built.ok || !state.replaceTopology(built.value).ok) {
    state.openToolPanel('guided-labs');
    return false;
  }
  setActiveLab(loaded.value);
  saveActiveLab(state.runtime.storage, loaded.value);
  state.openToolPanel('guided-labs');
  return true;
}
