import { isLabInProgress } from '../../../store/topologyAutosave';
import type { NetworkState } from '../../../store/useNetworkStore';
import { err, ok, type Result } from '../../../utils/guards';
import { setActiveLab } from '../../guided-labs/domain/activeLab';
import { describeLoadError, loadGuidedLab, type LabFetcher } from '../../guided-labs/domain/catalog';
import { saveActiveLab } from '../../guided-labs/domain/progress';
import { buildGuidedLabTopology } from '../../guided-labs/domain/setup';
import type { GuidedLab } from '../../guided-labs/domain/types';
import type { TopologyData } from '../../workspace/domain/workspaceModel';
import { decodeTopology, describeShareError, type ShareHash } from './shareLink';

/** A link that was read and checked, waiting for the user to accept it. */
export interface PendingLink {
  topology: TopologyData;
  /** Set for `#lab=` links. */
  lab: GuidedLab | null;
}

export interface LinkDeps {
  state: () => NetworkState;
  fetcher: LabFetcher;
  baseUrl: string;
}

/** Reads what a link holds. Nothing on the canvas changes. The error is a message for the user. */
export async function loadPendingLink(link: ShareHash, deps: LinkDeps): Promise<Result<PendingLink, string>> {
  if (link.kind === 'error') return err(describeShareError(link.error));
  const { ids, random } = deps.state().runtime;
  if (link.kind === 'topology') {
    const decoded = decodeTopology(link.payload, ids);
    return decoded.ok ? ok({ topology: decoded.value, lab: null }) : err(describeShareError(decoded.error));
  }
  const loaded = await loadGuidedLab(link.id, deps.fetcher, deps.baseUrl);
  if (!loaded.ok) return err(describeLoadError(loaded.error));
  const built = buildGuidedLabTopology(loaded.value, { ids, random });
  if (!built.ok) return err('The lab topology could not be built.');
  return ok({ topology: built.value, lab: loaded.value });
}

export const LAB_RUNNING_MESSAGE = 'A lab is in progress. Finish or reset it, then open the link again.';

/** Puts an accepted link on the canvas. */
export function openPendingLink(pending: PendingLink, state: () => NetworkState): Result<void, string> {
  if (isLabInProgress(state().currentLabSession)) return err(LAB_RUNNING_MESSAGE);
  const replaced = state().replaceTopology(pending.topology);
  if (!replaced.ok) {
    return err(replaced.error === 'lab-in-progress' ? LAB_RUNNING_MESSAGE : describeShareError('invalid-topology'));
  }
  setActiveLab(pending.lab);
  saveActiveLab(state().runtime.storage, pending.lab);
  if (pending.lab !== null) state().openToolPanel('guided-labs');
  return ok(undefined);
}

/** Removes the link from the address, so that a reload does not offer it again. */
export function cleanAddress(
  history: Pick<History, 'state' | 'replaceState'>,
  location: Pick<Location, 'pathname' | 'search'>,
): void {
  history.replaceState(history.state, '', `${location.pathname}${location.search}`);
}
