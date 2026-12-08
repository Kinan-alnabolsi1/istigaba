// The draft the assistant shows (FR-015): put in the TanStack cache by the create call (text, P2) or
// by the voice screen (P3, Q2), read here without a second request. A draft id from the route that is
// not in the cache (e.g. after the app restored the screen) is loaded with `getAiDraft`. Server data
// stays in TanStack Query only (never Zustand, never AsyncStorage).
import { toApiError } from '@istigaba/api-client';
import { useQuery } from '@tanstack/react-query';
import { aiDraftsApi, type AiDraft } from '../api/aiDrafts.api';

export const aiDraftKeys = {
  all: ['ai-draft'] as const,
  detail: (draftId: string) => ['ai-draft', draftId] as const,
};

export function useAiDraft(draftId: string | null) {
  return useQuery<AiDraft>({
    queryKey: aiDraftKeys.detail(draftId ?? ''),
    queryFn: () => aiDraftsApi.get(draftId ?? ''),
    enabled: draftId !== null,
    // A draft changes only through this citizen's own actions (review, P4), which update the cache.
    staleTime: Infinity,
    // 404 (purged or not the caller's) and other 4xx answers are final; a lost connection or a 5xx
    // is tried once more, quickly, before the screen offers "Try again" (P4).
    retry: (failures, error) => {
      const { status } = toApiError(error);
      return (status === 0 || status >= 500) && failures < 1;
    },
    retryDelay: 300,
  });
}
