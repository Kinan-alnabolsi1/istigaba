// Losing access to a chat (FR-025, NFR-007, S9-G6). A 403 or 404 on any chat request (a forward read,
// an older page or a send) means the thread is not, or no longer, this citizen's: nothing of it may
// stay in memory, and no answer still on its way may bring it back.
import { toApiError } from '@istigaba/api-client';
import type { Query, QueryClient } from '@tanstack/react-query';
import { chatKeys } from './chatKeys';

export function isDenied(error: unknown): boolean {
  const { status } = toApiError(error);
  return status === 403 || status === 404;
}

/** The cached thread as it is when a request starts; `dropThread` needs it if that request is denied. */
export function threadQuery(client: QueryClient, reportId: string): Query | undefined {
  return client.getQueryCache().find({ queryKey: chatKeys.thread(reportId), exact: true });
}

/**
 * Drops the thread after an older page or a send was denied, leaving it as a denied forward read does:
 * no data, and the denial as its error. A read still running is cancelled first, so its late answer is
 * ignored. `asked` is the thread the denied request belonged to: once a session has ended, its query is
 * gone, and a late denial must not touch the thread of the next session.
 */
export function dropThread(
  client: QueryClient,
  reportId: string,
  asked: Query | undefined,
  error: unknown,
): void {
  if (!asked || threadQuery(client, reportId) !== asked) return;
  void asked.cancel({ silent: true });
  asked.setState({
    data: undefined,
    error: toApiError(error),
    errorUpdatedAt: Date.now(),
    status: 'error',
    fetchStatus: 'idle',
  });
}
