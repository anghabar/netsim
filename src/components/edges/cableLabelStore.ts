import { create } from 'zustand';
import type { CableLabel } from '../../utils/topology/cableNames';

interface CableLabelState {
  byCable: Record<string, CableLabel[]>;
  /** An empty list takes the cable out. */
  set: (id: string, labels: CableLabel[]) => void;
}

/** Each cable tells where its ends are; they are placed in one go. Not saved. */
export const useCableLabels = create<CableLabelState>()((set) => ({
  byCable: {},
  set: (id, labels) =>
    set((state) => {
      const byCable = { ...state.byCable };
      if (labels.length > 0) byCable[id] = labels;
      else delete byCable[id];
      return { byCable };
    }),
}));
