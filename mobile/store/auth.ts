import { isAxiosError } from 'axios';
import { create } from 'zustand';
import { getItem, setItem, deleteItem } from '../services/storage';
import { User } from '../types/car';
import { getMe } from '../services/api';
import { removeCallAlerts } from '../services/callAlerts';

interface AuthState {
  user: User | null;
  isLoading: boolean;
  setUser: (user: User | null) => void;
  loadUser: () => Promise<void>;
  /** Picks up plan and slot changes. Unlike loadUser, never signs out. */
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isLoading: true,
  setUser: (user) => set({ user }),
  loadUser: async () => {
    try {
      const token = await getItem('token');
      if (!token) {
        set({ isLoading: false });
        return;
      }
      const user = await getMe();
      set({ user, isLoading: false });
    } catch (err) {
      // A bad connection must not sign a seller out as they open a call alert
      if (isAxiosError(err) && err.response?.status === 401) await deleteItem('token');
      set({ user: null, isLoading: false });
    }
  },
  refreshUser: async () => {
    try {
      set({ user: await getMe() });
    } catch {
      // Keep what we have; the server still enforces every limit
    }
  },
  logout: async () => {
    await removeCallAlerts();
    await deleteItem('token');
    set({ user: null });
  },
}));
