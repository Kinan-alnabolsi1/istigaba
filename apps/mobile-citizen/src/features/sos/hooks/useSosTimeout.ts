import { resolveSosTimeout } from '../countdown';
import { usePublicSettings } from './usePublicSettings';

/**
 * The countdown length in seconds from what is cached now: a valid server value (3–30), otherwise
 * 5 s (Q2), including while the request is still pending or after it failed.
 */
export function useSosTimeout(): number {
  const { data } = usePublicSettings();
  return resolveSosTimeout(data?.sos_cancel_timeout_seconds);
}
