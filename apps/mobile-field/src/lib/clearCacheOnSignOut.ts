// Server data belongs to one session (NFR-016). `useLogout` clears the cache itself, but a session can
// also end without it (refresh refused, account disabled): the next rep on this phone must not find
// the previous rep's missions, reports or notifications in memory. Same rule as in the citizen app.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { auth } from './api';

export function useClearCacheOnSignOut(): void {
  const queryClient = useQueryClient();
  const signedOut = auth.useSession((s) => s.status === 'signedOut');
  useEffect(() => {
    if (signedOut) queryClient.removeQueries();
  }, [queryClient, signedOut]);
}
