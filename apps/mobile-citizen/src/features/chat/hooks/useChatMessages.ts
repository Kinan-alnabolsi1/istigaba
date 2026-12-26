// The chat thread of one report (FR-025, docs/plans/S9-mobile.md §7 P1). Server state in the
// TanStack Query cache only (memory): never AsyncStorage or Zustand, never logged.
//
// Loading strategy (S9-G4: ascending id, `after_id` strict; the contract has no way to ask for the
// newest page directly):
// - First load: page 1 at CHAT_PAGE_SIZE. If `meta.total` fits on it, that is the whole chat;
//   otherwise the last page (`ceil(total / size)`) is loaded so the newest messages show first, and
//   older pages load on request (`loadOlder`, oldest first means earlier pages never change).
// - Every later fetch (mount, screen focus, app foreground, pull to refresh, after a send, realtime
//   hint) only catches up with `after_id` = `cursor`, repeating while a full page comes back.
//   Nothing is polled on a timer (owner Q1, S6 Q4): no `refetchInterval` here.
// - `cursor` is the last id a forward read returned. A sent message, an older page or an event never
//   moves it: the operations room's 41 may still be unread when the citizen's own 42 is stored.
// - Messages are merged by `id` (no duplicates, ascending order) into whatever the cache holds at
//   the end of the fetch, so a message written by a send or an older page loaded meanwhile is kept.
import { toApiError } from '@istigaba/api-client';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { chatApi, type ChatMessage } from '../api/chat.api';
import { forReport, lastPageFor, maxId, mergeMessages } from '../thread';
import { chatKeys } from './chatKeys';

/** The contract's largest page (`per_page` ≤ 100, D-27). */
export const CHAT_PAGE_SIZE = 100;
/** Upper bound of catch-up requests in one fetch, so a server that ignores `after_id` cannot loop. */
export const MAX_CATCH_UP_PAGES = 10;

export interface ChatThread {
  /** Ascending by id, no duplicates, only messages of this report. */
  messages: ChatMessage[];
  /** The oldest page loaded at CHAT_PAGE_SIZE; 1 means there is nothing older to load. */
  oldestPage: number;
  /** The greatest id returned by the last successful forward read; undefined for an empty chat. */
  cursor: number | undefined;
}

/** A list error that retrying will not change, and 429, whose wait belongs to the server (NFR-011). */
const FINAL_STATUSES = new Set([400, 401, 403, 404, 429]);

/** The report's chat is not (or no longer) this citizen's: nothing of it may stay in memory. */
const isDenied = (error: unknown): boolean => {
  const { status } = toApiError(error);
  return status === 403 || status === 404;
};

export const isChatNotFound = (error: unknown): boolean =>
  error !== null && error !== undefined && toApiError(error).status === 404;

async function loadInitial(reportId: string): Promise<ChatThread> {
  const first = await chatApi.list(reportId, { page: 1, per_page: CHAT_PAGE_SIZE });
  const last = lastPageFor(first.meta.total, CHAT_PAGE_SIZE);
  const newest =
    last <= 1 ? first : await chatApi.list(reportId, { page: last, per_page: CHAT_PAGE_SIZE });
  const messages = mergeMessages([], forReport(newest.data, reportId));
  return { messages, oldestPage: last, cursor: maxId(messages) };
}

/** Every message after `afterId`, page by page, each time from the greatest id read so far. */
async function fetchNewer(
  reportId: string,
  afterId: number,
): Promise<Pick<ChatThread, 'messages'> & { cursor: number }> {
  let collected: ChatMessage[] = [];
  let cursor = afterId;
  for (let request = 0; request < MAX_CATCH_UP_PAGES; request += 1) {
    const page = await chatApi.list(reportId, {
      after_id: cursor,
      page: 1,
      per_page: CHAT_PAGE_SIZE,
    });
    const fresh = forReport(page.data, reportId);
    collected = mergeMessages(collected, fresh);
    const next = maxId(fresh);
    if (next === undefined || next <= cursor) break;
    cursor = next;
    if (page.data.length < CHAT_PAGE_SIZE) break;
  }
  return { messages: collected, cursor };
}

async function readThread(client: QueryClient, reportId: string): Promise<ChatThread> {
  const key = chatKeys.thread(reportId);
  const cached = client.getQueryData<ChatThread>(key);

  if (cached?.cursor === undefined) {
    const initial = await loadInitial(reportId);
    const latest = client.getQueryData<ChatThread>(key);
    return {
      messages: mergeMessages(latest?.messages ?? [], initial.messages),
      oldestPage: initial.oldestPage,
      cursor: initial.cursor,
    };
  }

  const newer = await fetchNewer(reportId, cached.cursor);
  const latest = client.getQueryData<ChatThread>(key) ?? cached;
  return {
    ...latest,
    messages: mergeMessages(latest.messages, newer.messages),
    cursor: newer.cursor,
  };
}

async function fetchThread(client: QueryClient, reportId: string): Promise<ChatThread> {
  try {
    return await readThread(client, reportId);
  } catch (error) {
    if (isDenied(error)) {
      // TanStack keeps the old data on an error; after a denial it must go (S9-G6).
      client
        .getQueryCache()
        .find({ queryKey: chatKeys.thread(reportId), exact: true })
        ?.setState({ data: undefined });
    }
    throw error;
  }
}

export function useChatMessages(reportId: string | undefined) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: chatKeys.thread(reportId ?? ''),
    queryFn: () => fetchThread(client, reportId ?? ''),
    enabled: Boolean(reportId),
    // 400/401/403/404 stay as they are ("not found" included); anything else is tried once more.
    retry: (count, error) => !FINAL_STATUSES.has(toApiError(error).status) && count < 1,
  });

  const [older, setOlder] = useState<{ loading: boolean; error: unknown }>({
    loading: false,
    error: null,
  });
  const loadingOlder = useRef(false);

  /** Loads the page before the oldest one shown and merges it. Ignored while one is loading. */
  const loadOlder = useCallback(async () => {
    if (!reportId || loadingOlder.current) return;
    const key = chatKeys.thread(reportId);
    const current = client.getQueryData<ChatThread>(key);
    if (!current || current.oldestPage <= 1) return;

    loadingOlder.current = true;
    setOlder({ loading: true, error: null });
    const page = current.oldestPage - 1;
    try {
      const result = await chatApi.list(reportId, { page, per_page: CHAT_PAGE_SIZE });
      client.setQueryData<ChatThread>(key, (latest) =>
        latest
          ? {
              ...latest,
              messages: mergeMessages(latest.messages, forReport(result.data, reportId)),
              oldestPage: Math.min(latest.oldestPage, page),
            }
          : latest,
      );
      setOlder({ loading: false, error: null });
    } catch (error) {
      setOlder({ loading: false, error });
    } finally {
      loadingOlder.current = false;
    }
  }, [client, reportId]);

  /**
   * Catch up now (P4 triggers: screen focus, pull to refresh). A fetch already running is reused
   * (`cancelRefetch: false`), so focus + foreground + pull at once send one request. Never throws: a
   * failure stays on the query and the messages already shown are kept.
   */
  const { refetch } = query;
  const refresh = useCallback(async () => {
    if (!reportId) return;
    await refetch({ cancelRefetch: false });
  }, [refetch, reportId]);

  const mounted = useRef(true);
  const waiting = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (waiting.current) clearTimeout(waiting.current);
    };
  }, []);

  /**
   * Catch up for a realtime signal. Unlike `refresh`, a read already running does not count: it may
   * have started before the message was stored. One more read follows it, shared by every signal that
   * arrives before that read starts. After a 429 the read waits once for `Retry-After` (NFR-011).
   */
  const signalled = useRef(false);
  const catchUp = useCallback(async () => {
    if (!reportId || signalled.current) return;
    signalled.current = true;
    if (client.isFetching({ queryKey: chatKeys.thread(reportId), exact: true }) > 0) {
      await refetch({ cancelRefetch: false });
    }
    while (mounted.current) {
      signalled.current = false;
      const { error } = await refetch({ cancelRefetch: false });
      const failure = error ? toApiError(error) : undefined;
      const seconds = failure?.status === 429 ? (failure.retryAfterSeconds ?? 0) : 0;
      if (seconds <= 0 || signalled.current) return;
      signalled.current = true;
      await new Promise<void>((resolve) => {
        waiting.current = setTimeout(resolve, seconds * 1000);
      });
    }
  }, [client, refetch, reportId]);

  return {
    query,
    refresh,
    catchUp,
    /** 403/404: the messages were dropped from memory and the realtime channel must be left. */
    accessLost: query.isError && isDenied(query.error),
    /** A catch-up failed while messages are shown: a non-blocking notice, the list stays. */
    refreshFailed: query.isError && query.data !== undefined,
    messages: query.data?.messages ?? [],
    isNotFound: isChatNotFound(query.error),
    hasOlder: (query.data?.oldestPage ?? 1) > 1,
    loadOlder,
    isLoadingOlder: older.loading,
    olderError: older.error,
  };
}
