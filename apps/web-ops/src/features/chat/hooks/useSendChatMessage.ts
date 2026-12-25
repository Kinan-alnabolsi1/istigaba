import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isApiError } from '@istigaba/api-client';
import { useEffect, useState } from 'react';
import { sendMessage } from '../api/chat.api';
import { parseChatMessage } from '../schemas/message.schema';
import { denied, type useChatThread } from './useChatThread';

export function useSendChatMessage(reportId: string, thread: ReturnType<typeof useChatThread>) {
  const client = useQueryClient();
  const [text, setText] = useState('');
  const mutation = useMutation({
    mutationFn: (body: string) => sendMessage(reportId, body),
    retry: false,
    gcTime: 0,
    onSuccess: async (row) => {
      thread.append(row);
      setText('');
      await thread.refresh();
    },
    onError: async (error) => {
      if (isApiError(error) && error.status === 409) {
        void client.invalidateQueries({ queryKey: ['operations', 'reports', 'detail', reportId] });
      } else if (!isApiError(error) || error.status === 0 || error.status >= 500) {
        await thread.refresh();
      }
    },
  });
  const { error, reset } = mutation;
  const status = isApiError(error) ? error.status : undefined;
  const seconds = isApiError(error) && status === 429 ? error.retryAfterSeconds : undefined;
  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(reset, seconds * 1000);
    return () => clearTimeout(timer);
  }, [seconds, reset]);
  const parsed = parseChatMessage(text);
  const canSend =
    parsed !== null &&
    !mutation.isPending &&
    !seconds &&
    !thread.query.isError &&
    !thread.query.isFetching;
  return {
    text,
    setText,
    canSend,
    status,
    seconds,
    pending: mutation.isPending,
    success: mutation.isSuccess,
    denied: denied(error),
    failed: mutation.isError,
    send: () => {
      if (canSend) mutation.mutate(parsed);
    },
  };
}
