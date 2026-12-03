// Report types (FR-008 read with purpose=all, FR-036 writes) as server state.
import type { Schema } from '@istigaba/api-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api';

export type ReportType = Schema<'ReportType'>;
export type CreateReportTypeBody = Schema<'CreateReportTypeRequest'>;
export type UpdateReportTypeBody = Schema<'UpdateReportTypeRequest'>;

export const REPORT_TYPES_KEY = ['admin', 'report-types'] as const;

/** D-25: the SOS type is identified by its seeded name; the UI shows it as protected. */
export const SOS_TYPE_NAME = 'SOS عام';

export function useReportTypes() {
  return useQuery({
    queryKey: REPORT_TYPES_KEY,
    queryFn: async () =>
      (await api.request('get', '/report-types', { query: { purpose: 'all' } })).data,
  });
}

export function useCreateReportType() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateReportTypeBody) =>
      api.request('post', '/admin/report-types', { body }),
    onSuccess: () => client.invalidateQueries({ queryKey: REPORT_TYPES_KEY }),
  });
}

export function useUpdateReportType() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: UpdateReportTypeBody }) =>
      api.request('patch', '/admin/report-types/{reportTypeId}', {
        path: { reportTypeId: id },
        body,
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: REPORT_TYPES_KEY }),
  });
}
