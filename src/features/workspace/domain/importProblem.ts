import { parseTopology } from '../../../utils/topology/topologyGuards';

/** Why a file or a link cannot be used, when the reason can be named. */
export type TopologyImportProblem = 'duplicate-id' | 'missing-port' | 'unknown-model' | 'invalid-topology';

/**
 * Names the first problem in an untrusted topology.
 * `null` means the topology can be imported.
 */
export function topologyImportProblem(input: unknown): TopologyImportProblem | null {
  const parsed = parseTopology(input);
  if (!parsed.ok) {
    if (parsed.error.code === 'duplicate-id') return 'duplicate-id';
    if (parsed.error.code === 'dangling-cable') return 'missing-port';
    return 'invalid-topology';
  }
  if (parsed.value.warnings.some((warning) => warning.code === 'unknown-model')) return 'unknown-model';
  return null;
}
