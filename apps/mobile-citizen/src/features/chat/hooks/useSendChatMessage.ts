// Sending a chat message (FR-025, docs/plans/S9-mobile.md §7 P1, owner Q3–Q5).
//
// - The text is checked by the chat schema and sent trimmed; an invalid text sends nothing.
// - Never retried automatically (`retry: 0`): the contract has no Idempotency-Key for chat (S9-G7).
// - 201: the returned message is merged into the thread by id, then the thread catches up with
//   `after_id` for anything the operations room sent meanwhile. No optimistic "pending" bubble (Q3).
// - 409 `report_closed`: the report is fetched again, so `canSend` turns false (D-18).
// - 429: `cooldownUntil` (local UI state, not server data) from `Retry-After` (NFR-011).
// - No connection / 5xx (uncertain): the thread catches up before the mutation settles, so the
//   citizen sees whether the message arrived before sending it again (Q3).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslate } from '../../../lib/messages';
import { myReportsKeys } from '../../my-reports';
import { chatApi, type ChatMessage } from '../api/chat.api';
import { toChatSendError } from '../errors';
import { createChatMessageSchema } from '../schemas/message.schema';
import { forReport, mergeMessages } from '../thread';
import { chatKeys } from './chatKeys';
import type { ChatThread } from './useChatMessages';

export function useSendChatMessage(reportId: string) {
  const client = useQueryClient();
  const translate = useTranslate();
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const threadKey = chatKeys.thread(reportId);

  const mutation = useMutation<ChatMessage, unknown, string>({
    mutationFn: (text) => {
      const { message } = createChatMessageSchema(translate).parse({ message: text });
      return chatApi.send(reportId, { message });
    },
    retry: 0,
    onSuccess: (message) => {
      setCooldownUntil(null);
      client.setQueryData<ChatThread>(threadKey, (thread) =>
        thread
          ? { ...thread, messages: mergeMessages(thread.messages, forReport([message], reportId)) }
          : thread,
      );
      void client.invalidateQueries({ queryKey: threadKey });
    },
    onError: async (error) => {
      const failure = toChatSendError(error);
      if (failure.kind === 'closed') {
        await client.invalidateQueries({ queryKey: myReportsKeys.detail(reportId) });
      } else if (failure.kind === 'rate_limited' && failure.retryAfterSeconds !== undefined) {
        setCooldownUntil(Date.now() + failure.retryAfterSeconds * 1000);
      } else if (failure.kind === 'uncertain') {
        await client.refetchQueries({ queryKey: threadKey });
      }
    },
  });

  const failure = useMemo(
    () => (mutation.error ? toChatSendError(mutation.error) : null),
    [mutation.error],
  );

  return {
    /** Sends the text (trimmed). Pass `onSuccess` to clear the composer only after a 201. */
    send: mutation.mutate,
    isSending: mutation.isPending,
    failure,
    /** Epoch ms until which sending stays disabled after a 429 with `Retry-After`, else null. */
    cooldownUntil,
    reset: mutation.reset,
  };
}
