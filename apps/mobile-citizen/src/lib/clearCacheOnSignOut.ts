// Server data belongs to one session (S9-G6). `useLogout` clears the cache itself, but a session can
// also end without it (refresh refused, account disabled): the next user of the phone must not find
// the previous citizen's reports or chat in memory.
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
