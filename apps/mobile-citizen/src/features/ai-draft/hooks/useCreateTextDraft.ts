// POST /me/ai-drafts/text for the assistant composer (FR-013). The created draft goes into the
// TanStack cache under its id. Leaving the screen aborts a pending request (S8 plan §10, §17).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { aiDraftsApi } from '../api/aiDrafts.api';
import { aiDraftKeys } from './useAiDraft';

export function useCreateTextDraft() {
  const queryClient = useQueryClient();
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  return useMutation({
    mutationFn: (inputText: string) => {
      const next = new AbortController();
      controller.current = next;
      return aiDraftsApi.createFromText(inputText, { signal: next.signal });
    },
    onSuccess: (draft) => queryClient.setQueryData(aiDraftKeys.detail(draft.id), draft),
  });
}
