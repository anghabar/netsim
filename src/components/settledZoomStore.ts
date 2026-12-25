import { create } from 'zustand';

interface SettledZoomState {
  zoom: number;
  settle: (zoom: number) => void;
}

/** The zoom of the map once it stops moving. Not saved. */
export const useSettledZoomStore = create<SettledZoomState>()((set) => ({
  zoom: 1,
  settle: (zoom) => set((state) => (state.zoom === zoom ? state : { zoom })),
}));
