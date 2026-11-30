import { create } from 'zustand';
import { getItem, setItem, deleteItem } from '../services/storage';
import { User } from '../types/car';
import { getMe } from '../services/api';

interface AuthState {
  user: User | null;
  isLoading: boolean;
  setUser: (user: User | null) => void;
  loadUser: () => Promise<void>;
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
    } catch {
      await deleteItem('token');
      set({ user: null, isLoading: false });
    }
  },
  logout: async () => {
    await deleteItem('token');
    set({ user: null });
  },
}));
