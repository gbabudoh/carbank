import { create } from 'zustand';
import { getUnread } from '../services/api';

interface InboxState {
  /** Conversations with something new, shown on the Inbox tab */
  unread: number;
  setUnread: (unread: number) => void;
  refreshUnread: () => Promise<void>;
}

export const useInboxStore = create<InboxState>((set) => ({
  unread: 0,
  setUnread: (unread) => set({ unread }),
  refreshUnread: async () => {
    try {
      set({ unread: await getUnread() });
    } catch {
      // Keep the last number; the next check may get through
    }
  },
}));
