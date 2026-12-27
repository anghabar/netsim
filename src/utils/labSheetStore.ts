import { create } from 'zustand';

/** Folded: the open lab is one line with the next step. */
export const useLabSheet = create<{ folded: boolean; setFolded: (folded: boolean) => void }>((set) => ({
  folded: false,
  setFolded: (folded) => set({ folded }),
}));
