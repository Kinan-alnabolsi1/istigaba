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
// - A 403/404 on any chat request drops the thread (./chatAccess, S9-G6).
import { toApiError } from '@istigaba/api-client';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { chatApi, type ChatMessage } from '../api/chat.api';
import { forReport, lastPageFor, maxId, mergeMessages } from '../thread';
import { dropThread, isDenied, threadQuery } from './chatAccess';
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

export const isChatNotFound = (error: unknown): boolean =>
  error !== null && error !== undefined && toApiError(error).status === 404;

/** The wait a 429 asks for (NFR-011), or 0 when there is none: nothing is guessed. */
function retryAfterMs(error: unknown): number {
  if (!error) return 0;
  const { status, retryAfterSeconds } = toApiError(error);
  return status === 429 ? Math.max(0, retryAfterSeconds ?? 0) * 1000 : 0;
}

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
  signal: AbortSignal,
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
    // Cancelled (access lost, session ended): the result is ignored, so ask for no more of it.
    if (signal.aborted) break;
    if (page.data.length < CHAT_PAGE_SIZE) break;
  }
  return { messages: collected, cursor };
}

async function readThread(
  client: QueryClient,
  reportId: string,
  signal: AbortSignal,
): Promise<ChatThread> {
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

  const newer = await fetchNewer(reportId, cached.cursor, signal);
  const latest = client.getQueryData<ChatThread>(key) ?? cached;
  return {
    ...latest,
    messages: mergeMessages(latest.messages, newer.messages),
    cursor: newer.cursor,
  };
}

async function fetchThread(
  client: QueryClient,
  reportId: string,
  signal: AbortSignal,
): Promise<ChatThread> {
  try {
    return await readThread(client, reportId, signal);
  } catch (error) {
    // TanStack keeps the old data on an error; after a denial it must go (S9-G6). The error itself is
    // stored by TanStack. A cancelled read no longer speaks for the thread.
    if (isDenied(error) && !signal.aborted) {
      threadQuery(client, reportId)?.setState({ data: undefined });
    }
    throw error;
  }
}

export function useChatMessages(reportId: string | undefined) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: chatKeys.thread(reportId ?? ''),
    queryFn: ({ signal }) => fetchThread(client, reportId ?? '', signal),
    enabled: Boolean(reportId),
    // 400/401/403/404 stay as they are ("not found" included); anything else is tried once more.
    retry: (count, error) => !FINAL_STATUSES.has(toApiError(error).status) && count < 1,
  });

  // Lost access stays lost until a read succeeds. While a denied thread is read again its query is
  // pending, without the error: the channel must not be joined on that, only to be refused again.
  const denied = query.isError && isDenied(query.error);
  const [lostReportId, setLostReportId] = useState<string | undefined>(undefined);
  if (denied && lostReportId !== reportId) setLostReportId(reportId);
  else if (query.isSuccess && lostReportId !== undefined) setLostReportId(undefined);
  const accessLost =
    denied || (!query.isSuccess && lostReportId !== undefined && lostReportId === reportId);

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
    const asked = threadQuery(client, reportId);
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
      const refused = isDenied(error);
      if (refused) dropThread(client, reportId, asked, error);
      // After a denial the thread itself carries the error; there is no older page left to retry.
      setOlder({ loading: false, error: refused ? null : error });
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

  /**
   * Catch up for a realtime signal. Unlike `refresh`, a read already running does not count: it may
   * have started before the message was stored. One more read follows it, shared by every signal that
   * arrives before that read starts.
   *
   * After a 429 the next read waits for `Retry-After` (NFR-011, S9-G5). The signals behind it get that
   * one delayed read and no other: if it is refused too, the catch-up ends until the next signal.
   *
   * A signal for a thread whose last read was denied reads nothing (S9-G6). Refused subscriptions can
   * arrive before React has rendered the denial and left the channel; reading again would clear the
   * denial from the query, so the channel would be kept and every further signal would read once more.
   * Access is looked at again by `refresh` or by opening the chat.
   */
  const signalled = useRef(false);
  const running = useRef<{ stopWaiting?: () => void } | null>(null);

  /** Ends the catch-up and its waiting read. The chat calls it when it leaves the channel. */
  const cancelCatchUp = useCallback(() => {
    const current = running.current;
    running.current = null;
    signalled.current = false;
    current?.stopWaiting?.();
  }, []);
  // Also on unmount, on another report and once access is lost.
  useEffect(() => cancelCatchUp, [cancelCatchUp, reportId, accessLost]);

  const catchUp = useCallback(async () => {
    if (!reportId) return;
    const lastError = threadQuery(client, reportId)?.state.error;
    if (lastError && isDenied(lastError)) return;
    signalled.current = true;
    if (running.current) return;
    const run: { stopWaiting?: () => void } = {};
    running.current = run;
    let delayed = false;

    while (signalled.current || delayed) {
      // Joining a read that is already running does not answer the signal.
      if (client.isFetching({ queryKey: chatKeys.thread(reportId), exact: true }) === 0) {
        signalled.current = false;
      }
      const { error } = await refetch({ cancelRefetch: false });
      if (running.current !== run) return;
      if (error && isDenied(error)) break;

      const wait = retryAfterMs(error);
      if (wait === 0) {
        delayed = false;
        continue;
      }
      // The delayed read was refused as well and nothing new was signalled: stop.
      if (delayed && !signalled.current) break;
      delayed = true;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, wait);
        run.stopWaiting = () => {
          clearTimeout(timer);
          resolve();
        };
      });
      if (running.current !== run) return;
    }
    running.current = null;
    signalled.current = false;
  }, [client, refetch, reportId]);

  return {
    query,
    refresh,
    catchUp,
    cancelCatchUp,
    /** 403/404: the messages were dropped from memory and the realtime channel must be left. */
    accessLost,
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
