import { create } from 'zustand';

/** The width of the tool panel on screen, 0 while there is none. FeaturePanelHost measures it. */
export const useToolPanelBox = create<{ width: number }>(() => ({ width: 0 }));
