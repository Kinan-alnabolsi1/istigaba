// Refetch on return to the foreground (FR-010, FR-011; S6 owner Q4: no timed polling). TanStack
// Query's focus manager follows AppState, so every mounted query refetches when the app becomes
// active again, subject to its `staleTime`. Nothing is fetched while the app is in the background.
import { focusManager } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

export function useRefetchOnForeground(): void {
  useEffect(() => {
    focusManager.setEventListener((setFocused) => {
      const subscription = AppState.addEventListener('change', (state) =>
        setFocused(state === 'active'),
      );
      return () => subscription.remove();
    });
    return () => {
      // Removes the AppState listener and goes back to the default "focused" state.
      focusManager.setEventListener(() => undefined);
      focusManager.setFocused(undefined);
    };
  }, []);
}
