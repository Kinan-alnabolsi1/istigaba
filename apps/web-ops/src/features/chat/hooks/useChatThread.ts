import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { isApiError } from '@istigaba/api-client';
import { useChatRealtime } from '../../realtime';
import { type ChatMessage, pageSize, readChat } from '../api/chat.api';

interface Thread {
  messages: ChatMessage[];
  oldestPage: number;
  // Only reads advance this boundary. A POST or event may overtake a missing lower ID.
  cursor: number;
}
export function merge(reportId: string, ...batches: ChatMessage[][]) {
  const rows = new Map<number, ChatMessage>();
  for (const batch of batches)
    for (const row of batch) if (row.report_id === reportId) rows.set(row.id, row);
  return [...rows.values()].sort((a, b) => a.id - b.id);
}

export const denied = (error: unknown) =>
  isApiError(error) && [401, 403, 404].includes(error.status);

async function read(
  reportId: string,
  cached: Thread | undefined,
  signal: AbortSignal,
): Promise<Thread> {
  if (!cached) {
    const first = await readChat(reportId);
    signal.throwIfAborted();
    const oldestPage = Math.max(1, Math.ceil(first.meta.total / pageSize));
    const latest = oldestPage === 1 ? first : await readChat(reportId, oldestPage);
    const messages = merge(reportId, latest.data);
    return { messages, oldestPage, cursor: messages.at(-1)?.id ?? 0 };
  }
  let cursor = cached.cursor;
  const newer: ChatMessage[] = [];
  for (let n = 0; n < 10; n++) {
    signal.throwIfAborted();
    const page = await readChat(reportId, 1, cursor);
    const fresh = merge(reportId, page.data);
    const next = fresh.at(-1)?.id;
    if (next === undefined || next <= cursor) break;
    newer.push(...fresh);
    cursor = next;
    if (page.data.length < pageSize || page.meta.total <= page.data.length) break;
  }
  return { ...cached, cursor, messages: merge(reportId, cached.messages, newer) };
}

export function useChatThread(reportId: string, userId: string) {
  const client = useQueryClient();
  const key = ['report-chat', userId, reportId] as const;
  const current = () => client.getQueryData<Thread>(key);
  const query = useQuery({
    queryKey: key,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const result = await read(reportId, current(), signal);
      const latest = current();
      return latest
        ? {
            ...result,
            oldestPage: latest.oldestPage,
            messages: merge(reportId, latest.messages, result.messages),
          }
        : result;
    },
  });
  const older = useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: (page: number) => readChat(reportId, page),
    onSuccess: (page, number) => {
      client.setQueryData<Thread>(key, (old) =>
        old
          ? { ...old, oldestPage: number, messages: merge(reportId, old.messages, page.data) }
          : undefined,
      );
    },
  });
  const forbidden = denied(query.error) || denied(older.error);
  const stopped = useRef(false);
  const queued = useRef(false);
  const pending = useRef<Promise<void> | null>(null);
  useEffect(() => {
    stopped.current = false;
    return () => {
      stopped.current = true;
    };
  }, []);
  const { refetch } = query;
  const refresh = useCallback(() => {
    if (stopped.current) return Promise.resolve();
    if (pending.current) {
      queued.current = true;
      return pending.current;
    }
    // A hint during an outstanding GET requires a trailing read, not a cancelled request.
    const run = async () => {
      if (client.isFetching({ queryKey: ['report-chat', userId, reportId] }))
        await refetch({ cancelRefetch: false });
      do {
        if (stopped.current) return;
        queued.current = false;
        const result = await refetch({ cancelRefetch: false });
        if (result.isError) return;
      } while (queued.current);
    };
    pending.current = run().finally(() => {
      pending.current = null;
    });
    return pending.current;
  }, [refetch, client, userId, reportId]);
  useChatRealtime(forbidden ? null : reportId, () => {
    void refresh();
  });
  return {
    query,
    older,
    forbidden,
    refresh,
    append: (row: ChatMessage) => {
      client.setQueryData<Thread>(key, (old) =>
        old ? { ...old, messages: merge(reportId, old.messages, [row]) } : undefined,
      );
    },
  };
}
