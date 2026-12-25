/**
 * NetSim OSS - Auth Store
 * Minimal auth store for Open Source version.
 * Allows Guest/Demo access.
 */

import { create } from 'zustand';

export interface User {
  id: string;
  email: string;
  name: string;
  tier: 'basic' | 'pro' | 'enterprise';
  preferences?: any;
}

interface AuthState {
  activeUser: User | null;
  uid: string | null;
  loading: boolean;
  error: string | null;
  role: 'basic' | 'pro' | 'enterprise';
  isAuthenticated: boolean;
  mode: 'demo' | 'pro';

  // Actions
  login: (email: string, pass: string) => Promise<boolean>;
  loginWithOAuth: (provider: string) => Promise<boolean>;
  loginDemo: () => void;
  loginWithGoogle: () => Promise<boolean>;
  logout: () => void;
  initListener: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  activeUser: {
    id: 'guest-user',
    email: 'guest@netsim.dev',
    name: 'Guest User',
    tier: 'basic'
  },
  uid: 'guest-user',
  loading: false,
  error: null,
  role: 'basic',
  isAuthenticated: true,
  mode: 'demo',

  login: async (_email: string, _pass: string) => {
    set({ error: 'Manual login disabled' });
    return false;
  },

  loginWithOAuth: async (_provider: string) => {
    set({ error: 'OAuth disabled' });
    return false;
  },

  loginDemo: () => {
    const guestUser: User = {
      id: 'guest-user',
      email: 'guest@netsim.dev',
      name: 'Guest User',
      tier: 'basic'
    };
    set({
      activeUser: guestUser,
      uid: 'guest-user',
      mode: 'demo',
      isAuthenticated: false
    });
  },

  loginWithGoogle: async () => {
    set({ error: 'OAuth disabled' });
    return false;
  },

  logout: () => {
    set({ activeUser: null, uid: null, mode: 'demo', isAuthenticated: false });
  },

  initListener: () => {
  },
}));

export const getUserTier = () => 'basic';
