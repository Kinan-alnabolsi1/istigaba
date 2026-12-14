// Zustand: realtime connection status for the live indicator (UI state only, never persisted; root
// CLAUDE.md §9). Fed by the realtime client's onStatus; idle while signed out, in the background or
// without Reverb (plan S6-mobile §14.8).
import type { RealtimeStatus } from '@istigaba/mobile-auth';
import { create } from 'zustand';

interface RealtimeState {
  status: RealtimeStatus;
  setStatus: (status: RealtimeStatus) => void;
}

export const useRealtimeStore = create<RealtimeState>()((set) => ({
  status: 'idle',
  setStatus: (status) => set({ status }),
}));
