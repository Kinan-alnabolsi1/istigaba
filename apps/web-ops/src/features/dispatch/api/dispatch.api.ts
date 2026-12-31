// Dispatch (S7, FR-021, FR-026, FR-033): field units, the assignment of a report and its field action reports.
// Mutations refresh every report, map, assignment and unit query; a 409 refreshes too, so the page shows the
// current state after a conflict (another dispatcher, a field step, D-03).
import type { Schema } from '@istigaba/api-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api';

export type FieldUnit = Schema<'FieldUnit'>;
export type UnitAvailability = Schema<'UnitAvailability'>;
export type Assignment = Schema<'Assignment'>;
export type AssignmentResult = Schema<'AssignmentResult'>;
export type FieldAction = Schema<'FieldAction'>;
export type MissionStatus = Schema<'MissionStatus'>;

/** Every dispatch query lives under this key (realtime invalidates it). */
export const DISPATCH_KEY = ['operations', 'dispatch'] as const;
export const fieldActionsKey = (reportId: string) =>
  [...DISPATCH_KEY, reportId, 'field-actions'] as const;
/** Field unit lists (this feature and the live map share the prefix). */
export const FIELD_UNITS_KEY = ['field-units'] as const;

export function useFieldUnitsList(enabled = true) {
  return useQuery({
    queryKey: [...FIELD_UNITS_KEY, 'list'],
    enabled,
    queryFn: async () => (await api.request('get', '/field-units')).data,
  });
}

export function useReportAssignments(reportId: string, enabled = true) {
  return useQuery({
    queryKey: [...DISPATCH_KEY, reportId, 'assignments'],
    enabled,
    queryFn: async () =>
      (
        await api.request('get', '/operations/reports/{reportId}/assignments', {
          path: { reportId },
        })
      ).data,
  });
}

export function useReportFieldActions(reportId: string, enabled = true) {
  return useQuery({
    queryKey: fieldActionsKey(reportId),
    enabled,
    queryFn: async () =>
      (
        await api.request('get', '/operations/reports/{reportId}/field-actions', {
          path: { reportId },
        })
      ).data,
  });
}

function useDispatchMutation<TVariables>(
  run: (variables: TVariables) => Promise<AssignmentResult>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['operations', 'reports'] }),
        queryClient.invalidateQueries({ queryKey: ['operations', 'map'] }),
        queryClient.invalidateQueries({ queryKey: DISPATCH_KEY }),
        queryClient.invalidateQueries({ queryKey: FIELD_UNITS_KEY }),
      ]);
    },
  });
}

export function useAssignReport(reportId: string) {
  return useDispatchMutation<number>((fieldUnitId) =>
    api.request('post', '/operations/reports/{reportId}/assignments', {
      path: { reportId },
      body: { field_unit_id: fieldUnitId },
    }),
  );
}

export function useReassignReport(reportId: string) {
  return useDispatchMutation<{ fieldUnitId: number; note: string }>(({ fieldUnitId, note }) =>
    api.request('post', '/operations/reports/{reportId}/assignments/active/reassign', {
      path: { reportId },
      body: { field_unit_id: fieldUnitId, ...(note.trim() ? { note: note.trim() } : {}) },
    }),
  );
}

/**
 * Field action attachment through the authenticated client (Bearer + signed link, S7-D1). Refuses any URL
 * outside the API origin and this report's field-action path, so the token never leaves the API.
 */
export async function fetchFieldActionAttachment(
  downloadUrl: string,
  reportId: string,
): Promise<Blob> {
  const base = new URL(api.http.defaults.baseURL ?? '', window.location.origin);
  const url = new URL(downloadUrl, base);
  const expectedPath = `${base.pathname.replace(/\/$/, '')}/operations/reports/${reportId}/field-actions/`;
  if (url.origin !== base.origin || !url.pathname.startsWith(expectedPath)) {
    throw new Error('Unexpected attachment URL');
  }
  const response = await api.http.get<Blob>(url.toString(), {
    responseType: 'blob',
    maxRedirects: 0,
    baseURL: '',
  });
  return response.data;
}
