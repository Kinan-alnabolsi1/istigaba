// User management (FR-034) as server state. Server data stays in TanStack Query, never in Zustand.
import type { Schema } from '@istigaba/api-types';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api';

export type AdminUser = Schema<'UserAdmin'>;
export type CreateUserBody = Schema<'CreateUserRequest'>;
export type UpdateUserBody = Schema<'UpdateUserRequest'>;

export const USERS_KEY = ['admin', 'users'] as const;
export const USERS_PER_PAGE = 10;

export interface UserFilters {
  search: string;
  roleId: number | null;
  isActive: boolean | null;
  page: number;
}

export function useUsers(filters: UserFilters) {
  return useQuery({
    queryKey: [...USERS_KEY, filters],
    queryFn: () =>
      api.request('get', '/admin/users', {
        query: {
          page: filters.page,
          per_page: USERS_PER_PAGE,
          ...(filters.search.trim() ? { search: filters.search.trim() } : {}),
          ...(filters.roleId !== null ? { role_id: filters.roleId } : {}),
          ...(filters.isActive !== null ? { is_active: filters.isActive } : {}),
        },
      }),
    placeholderData: keepPreviousData,
  });
}

function useUserMutation<V>(fn: (vars: V) => Promise<AdminUser>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => client.invalidateQueries({ queryKey: USERS_KEY }),
  });
}

export function useCreateUser() {
  return useUserMutation((body: CreateUserBody) => api.request('post', '/admin/users', { body }));
}

export function useUpdateUser() {
  return useUserMutation(({ id, body }: { id: string; body: UpdateUserBody }) =>
    api.request('patch', '/admin/users/{userId}', { path: { userId: id }, body }),
  );
}

export function useDeactivateUser() {
  return useUserMutation((id: string) =>
    api.request('post', '/admin/users/{userId}/deactivate', { path: { userId: id } }),
  );
}

export function useReactivateUser() {
  return useUserMutation((id: string) =>
    api.request('post', '/admin/users/{userId}/reactivate', { path: { userId: id } }),
  );
}
