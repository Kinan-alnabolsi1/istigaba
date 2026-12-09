// Identity reveal (FR-037) server calls. The revealed identity is server state that must never be cached:
// the mutation keeps no data after the view (`gcTime: 0`), is never retried (each attempt is audited), and
// nothing here writes to Zustand, storage or the console (web-admin CLAUDE.md, H1).
import type { Schema } from '@istigaba/api-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api';

export type RevealedIdentity = Schema<'RevealedIdentity'>;
export type AuditLogEntry = Schema<'AuditLog'>;

/** Prefix shared with the audit-logs feature, so a reveal refreshes the audit log too. */
const AUDIT_LOGS_PREFIX = ['admin', 'audit-logs'] as const;
const HISTORY_KEY = [...AUDIT_LOGS_PREFIX, 'identity-reveal-history'] as const;
export const HISTORY_SIZE = 5;

export function useRevealIdentity() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ reportId, reason }: { reportId: string; reason: string }) =>
      api.request('post', '/admin/reports/{reportId}/reporter-identity/reveal', {
        path: { reportId },
        body: { reason },
      }),
    gcTime: 0,
    retry: false,
    // Failed attempts are audited too (D-29), so the history and the audit log refresh either way.
    onSettled: () => client.invalidateQueries({ queryKey: AUDIT_LOGS_PREFIX }),
  });
}

/** "Previous disclosures": the latest identity.reveal audit rows (never the identity itself). */
export function useRevealHistory(enabled: boolean) {
  return useQuery({
    queryKey: HISTORY_KEY,
    enabled,
    queryFn: async () =>
      (
        await api.request('get', '/admin/audit-logs', {
          query: { action: 'identity.reveal', page: 1, per_page: HISTORY_SIZE },
        })
      ).data,
  });
}
