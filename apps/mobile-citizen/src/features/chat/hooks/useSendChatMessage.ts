// Sending a chat message (FR-025, docs/plans/S9-mobile.md §7 P1 + P4, owner Q3–Q5).
//
// - The text is checked by the chat schema and sent trimmed; an invalid text sends nothing.
// - Never retried automatically (`retry: 0`): the contract has no Idempotency-Key for chat (S9-G7).
// - 201: the returned message is merged into the thread by id, then the thread catches up with
//   `after_id` for anything the operations room sent meanwhile. No optimistic "pending" bubble (Q3).
// - 409 `report_closed`: the report is fetched again, so `canSend` turns false (D-18).
// - 429: a cooldown (local UI state, not server data) from `Retry-After` (NFR-011). It ends with one
//   timeout at the time the server gave; nothing repeats on a timer.
// - 403 / 404: the chat is not (or no longer) this citizen's, so the thread is dropped as after a denied
//   read (./chatAccess, S9-G6). The screen then shows no history and no composer.
// - No connection / 5xx (uncertain): before the send settles, the thread catches up with a fresh
//   request made after the failure (Q3). If that catch-up brings a message of the citizen's, newer
//   than everything known before the send and with exactly the text sent, the server did store it:
//   the send counts as done and nothing is sent twice. Otherwise the failure stays "uncertain", the
//   text stays in the composer and the citizen decides whether to send it again.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useTranslate } from '../../../lib/messages';
import { myReportsKeys } from '../../my-reports';
import { chatApi, type ChatMessage } from '../api/chat.api';
import { toChatSendError } from '../errors';
import { createChatMessageSchema } from '../schemas/message.schema';
import { findStoredMessage, forReport, maxId, mergeMessages } from '../thread';
import { dropThread, isDenied, threadQuery } from './chatAccess';
import { chatKeys } from './chatKeys';
import type { ChatThread } from './useChatMessages';

export function useSendChatMessage(reportId: string) {
  const client = useQueryClient();
  const translate = useTranslate();
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const threadKey = chatKeys.thread(reportId);

  const mutation = useMutation<ChatMessage, unknown, string>({
    mutationFn: async (text) => {
      const { message } = createChatMessageSchema(translate).parse({ message: text });
      const knownBefore = maxId(client.getQueryData<ChatThread>(threadKey)?.messages ?? []);
      const asked = threadQuery(client, reportId);
      try {
        return await chatApi.send(reportId, { message });
      } catch (error) {
        if (isDenied(error)) dropThread(client, reportId, asked, error);
        if (toChatSendError(error).kind !== 'uncertain') throw error;
        // A new request (any running catch-up is replaced), so it starts after the failed send.
        await client.refetchQueries({ queryKey: threadKey }).catch(() => undefined);
        const thread = client.getQueryData<ChatThread>(threadKey);
        const stored = findStoredMessage(thread?.messages ?? [], message, knownBefore);
        if (stored) return stored;
        throw error;
      }
    },
    retry: 0,
    onSuccess: (message) => {
      setCooldownUntil(null);
      // Dropped while the send was on its way (access lost): the answer brings nothing back.
      if (client.getQueryData(threadKey) === undefined) return;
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
      } else if (failure.kind === 'rate_limited' && (failure.retryAfterSeconds ?? 0) > 0) {
        // A wait of 0 (or none) needs no cooldown: the message stays until the next send.
        setCooldownUntil(Date.now() + (failure.retryAfterSeconds ?? 0) * 1000);
      }
    },
  });

  // The cooldown ends once, at the time `Retry-After` gave; the 429 message goes with it.
  // `reset` is the observer's bound method: the same function on every render.
  const { reset } = mutation;
  useEffect(() => {
    if (cooldownUntil === null) return undefined;
    const end = () => {
      setCooldownUntil(null);
      reset();
    };
    const wait = cooldownUntil - Date.now();
    if (wait <= 0) {
      end();
      return undefined;
    }
    const timeout = setTimeout(end, wait);
    return () => clearTimeout(timeout);
  }, [cooldownUntil, reset]);

  const failure = useMemo(
    () => (mutation.error ? toChatSendError(mutation.error) : null),
    [mutation.error],
  );

  return {
    /** Sends the text (trimmed). Pass `onSuccess` to clear the composer only after the send is done. */
    send: mutation.mutate,
    isSending: mutation.isPending,
    failure,
    /** Epoch ms until which sending stays disabled after a 429 with `Retry-After`, else null. */
    cooldownUntil,
    isCoolingDown: cooldownUntil !== null,
    reset: mutation.reset,
  };
}
