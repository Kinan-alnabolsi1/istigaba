// Realtime connection state (UI state only, CLAUDE.md §9): status of the Reverb socket and the time of the
// last live update. Never holds server data; events only invalidate TanStack Query caches.
import { create } from 'zustand';
import type { RealtimeStatus } from '../lib/realtime/pusherClient';

interface RealtimeState {
  status: RealtimeStatus;
  lastUpdatedAt: number | null;
  setStatus: (status: RealtimeStatus) => void;
  touch: () => void;
}

export const useRealtimeStore = create<RealtimeState>((set) => ({
  status: 'idle',
  lastUpdatedAt: null,
  setStatus: (status) =>
    set((state) => ({
      status,
      // Connecting counts as an update: the queries refetch right after (re)connection.
      lastUpdatedAt: status === 'connected' ? Date.now() : state.lastUpdatedAt,
    })),
  touch: () => set({ lastUpdatedAt: Date.now() }),
}));
