// The home card's badge count (owner Q2) with its refresh: the query's mount fetch, home regaining
// focus (the first focus is the mount, so nothing more), the app back in the foreground (app-wide
// focus manager) and every notification mark (it sits under ['notifications']). No timer.
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { useAreaAlertsBadge, useAreaAlertsBadgeQuery } from './useAreaAlertsBadge';

export function useAreaAlertsHomeBadge(): number | undefined {
  const { refetch } = useAreaAlertsBadgeQuery();
  const count = useAreaAlertsBadge();
  const focusedBefore = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!focusedBefore.current) {
        focusedBefore.current = true;
        return;
      }
      void refetch({ cancelRefetch: false });
    }, [refetch]),
  );
  return count;
}
