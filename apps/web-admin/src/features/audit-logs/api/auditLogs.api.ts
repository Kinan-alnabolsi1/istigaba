// Audit log (FR-035) as server state: read-only, newest first. There is no write call here.
import type { Schema } from '@istigaba/api-types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '../../../lib/api';

export type AuditLogEntry = Schema<'AuditLog'>;

export const AUDIT_LOGS_KEY = ['admin', 'audit-logs'] as const;
export const AUDIT_PER_PAGE = 20;

export interface AuditFilters {
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  from: string | undefined;
  to: string | undefined;
  page: number;
}

export const EMPTY_AUDIT_FILTERS: AuditFilters = {
  actorId: '',
  action: '',
  entityType: '',
  entityId: '',
  from: undefined,
  to: undefined,
  page: 1,
};

export function useAuditLogs(f: AuditFilters) {
  return useQuery({
    queryKey: [...AUDIT_LOGS_KEY, f],
    queryFn: () =>
      api.request('get', '/admin/audit-logs', {
        query: {
          page: f.page,
          per_page: AUDIT_PER_PAGE,
          ...(f.actorId ? { actor_id: f.actorId } : {}),
          ...(f.action ? { action: f.action } : {}),
          ...(f.entityType ? { entity_type: f.entityType } : {}),
          ...(f.entityId.trim() ? { entity_id: f.entityId.trim() } : {}),
          ...(f.from ? { from: f.from } : {}),
          ...(f.to ? { to: f.to } : {}),
        },
      }),
    placeholderData: keepPreviousData,
  });
}

/** Administrators, for the actor filter (most S2 audit rows are theirs). */
export function useAdministrators(adminRoleId: number | undefined) {
  return useQuery({
    queryKey: ['admin', 'users', 'administrators', adminRoleId],
    enabled: adminRoleId !== undefined,
    queryFn: async () =>
      (
        await api.request('get', '/admin/users', {
          query: { role_id: adminRoleId ?? 0, per_page: 100 },
        })
      ).data,
    staleTime: 60_000,
  });
}
