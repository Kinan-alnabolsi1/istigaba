// Live updates of the open chat (FR-025, S9-G6, docs/plans/S9-mobile.md §7 P4-RT). Joins
// `private-report-chat.{reportId}` on the app's one connection while this chat is the focused screen,
// and leaves it on blur, another report, sign-out, the background (the connection itself closes) and
// loss of access. A signal carries nothing: the messages are always read over REST.
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { useRealtimeClient } from '../../../lib/realtime';

/**
 * Pass null to stay out of the channel (access lost). `onLeave` runs whenever the channel is left, so
 * a read still waiting for an earlier signal can be dropped; joining again signals a new one.
 */
export function useChatRealtime(
  reportId: string | null,
  onSignal: () => void,
  onLeave: () => void,
): void {
  const client = useRealtimeClient();
  const signal = useRef(onSignal);
  signal.current = onSignal;
  const left = useRef(onLeave);
  left.current = onLeave;

  useFocusEffect(
    useCallback(() => {
      if (!client || !reportId) return undefined;
      const read = () => signal.current();
      const leave = client.joinReportChat({
        reportId,
        onHint: read,
        // The first success and every reconnect: messages may have been missed before it.
        onSubscribed: read,
        // REST is the authority on access: the read clears the messages if it is refused too.
        onDenied: read,
      });
      return () => {
        leave();
        left.current();
      };
    }, [client, reportId]),
  );
}
