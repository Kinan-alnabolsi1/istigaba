// Roles and permissions (FR-004) as server state. Permission codes come only from the API (D-34).
import type { Schema } from '@istigaba/api-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api';

export type AdminRole = Schema<'Role'>;
export type AdminPermission = Schema<'Permission'>;

export const ROLES_KEY = ['admin', 'roles'] as const;
export const PERMISSIONS_KEY = ['admin', 'permissions'] as const;

export function useRoles() {
  return useQuery({
    queryKey: ROLES_KEY,
    queryFn: async () => (await api.request('get', '/admin/roles')).data,
    staleTime: 60_000,
  });
}

export function usePermissions() {
  return useQuery({
    queryKey: PERMISSIONS_KEY,
    queryFn: async () => (await api.request('get', '/admin/permissions')).data,
    staleTime: 5 * 60_000,
  });
}

export function useReplaceRolePermissions() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ roleId, permissionIds }: { roleId: number; permissionIds: number[] }) =>
      api.request('put', '/admin/roles/{roleId}/permissions', {
        path: { roleId },
        body: { permission_ids: permissionIds },
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: ROLES_KEY }),
  });
}
