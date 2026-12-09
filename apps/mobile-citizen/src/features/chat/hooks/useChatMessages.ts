// The chat thread of one report (FR-025, docs/plans/S9-mobile.md §7 P1). Server state in the
// TanStack Query cache only (memory): never AsyncStorage or Zustand, never logged.
//
// Loading strategy ("Proposed" until Track A answers S9-G4; the contract lists oldest first and has
// no way to ask for the newest page directly):
// - First load: page 1 at CHAT_PAGE_SIZE. If `meta.total` fits on it, that is the whole chat;
//   otherwise the last page (`ceil(total / size)`) is loaded so the newest messages show first, and
//   older pages load on request (`loadOlder`, oldest first means earlier pages never change).
// - Every later fetch (mount, screen focus, app foreground, pull to refresh, after a send) only
//   catches up with `after_id` = the greatest known id, repeating while a full page comes back.
//   Nothing is polled on a timer (owner Q1, S6 Q4): no `refetchInterval` here.
// - Messages are merged by `id` (no duplicates, ascending order) into whatever the cache holds at
//   the end of the fetch, so a message written by a send or an older page loaded meanwhile is kept.
import { toApiError } from '@istigaba/api-client';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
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
}

/** A list error that retrying will not change. */
const FINAL_STATUSES = new Set([400, 401, 403, 404]);

export const isChatNotFound = (error: unknown): boolean =>
  error !== null && error !== undefined && toApiError(error).status === 404;

async function loadInitial(reportId: string): Promise<ChatThread> {
  const first = await chatApi.list(reportId, { page: 1, per_page: CHAT_PAGE_SIZE });
  const last = lastPageFor(first.meta.total, CHAT_PAGE_SIZE);
  if (last <= 1) {
    return { messages: mergeMessages([], forReport(first.data, reportId)), oldestPage: 1 };
  }
  const newest = await chatApi.list(reportId, { page: last, per_page: CHAT_PAGE_SIZE });
  return { messages: mergeMessages([], forReport(newest.data, reportId)), oldestPage: last };
}

/** Every message after `afterId`, page by page, each time from the greatest id seen so far. */
async function fetchNewer(reportId: string, afterId: number): Promise<ChatMessage[]> {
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
    if (page.data.length < CHAT_PAGE_SIZE || next === undefined || next <= cursor) break;
    cursor = next;
  }
  return collected;
}

async function fetchThread(client: QueryClient, reportId: string): Promise<ChatThread> {
  const key = chatKeys.thread(reportId);
  const cached = client.getQueryData<ChatThread>(key);
  const afterId = cached ? maxId(cached.messages) : undefined;

  if (afterId === undefined) {
    const initial = await loadInitial(reportId);
    const latest = client.getQueryData<ChatThread>(key);
    return {
      messages: mergeMessages(latest?.messages ?? [], initial.messages),
      oldestPage: initial.oldestPage,
    };
  }

  const newer = await fetchNewer(reportId, afterId);
  const latest = client.getQueryData<ChatThread>(key) ?? (cached as ChatThread);
  return { ...latest, messages: mergeMessages(latest.messages, newer) };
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

  return {
    query,
    refresh,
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
