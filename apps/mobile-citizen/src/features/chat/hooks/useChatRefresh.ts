// When the chat looks for new messages (FR-025, plan §7 P4, owner Q1: no polling, no timer).
//
// 1. Opening the screen: the thread query's own mount fetch (first load, or `after_id` catch-up when
//    the thread is still cached from an earlier visit).
// 2. The screen gaining focus again (e.g. Back from another screen): `useFocusEffect` below. The
//    first focus is the opening itself, already covered by (1), so it sends nothing more.
// 3. The app returning to the foreground: the app-wide `useRefetchOnForeground` feeds AppState into
//    TanStack's focus manager, and the thread and report queries refetch on focus. Nothing is fetched
//    while the app is in the background.
// 4. Pull to refresh: `onPullToRefresh`, with its own spinner state.
// 5. After every successful send: `useSendChatMessage` invalidates the thread.
// 6. A realtime signal while the chat is open: `useChatRealtime`, which queues a read of its own.
// Triggers 1–5 reuse a fetch that is already running (`cancelRefetch: false`), so they never stack.
// The report is fetched with the thread, so a report closed meanwhile turns the composer off (D-18).
// Leaving the screen unmounts it: expo-router removes the focus listener, nothing else is subscribed.
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

export function useChatRefresh({
  refreshThread,
  refetchReport,
}: {
  refreshThread: () => Promise<unknown>;
  refetchReport: () => Promise<unknown>;
}) {
  const refreshAll = useCallback(
    () => Promise.allSettled([refreshThread(), refetchReport()]),
    [refreshThread, refetchReport],
  );

  const focusedBefore = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!focusedBefore.current) {
        focusedBefore.current = true;
        return;
      }
      void refreshAll();
    }, [refreshAll]),
  );

  const [isPullRefreshing, setPullRefreshing] = useState(false);
  const onPullToRefresh = useCallback(async () => {
    setPullRefreshing(true);
    try {
      await refreshAll();
    } finally {
      setPullRefreshing(false);
    }
  }, [refreshAll]);

  return { isPullRefreshing, onPullToRefresh };
}
