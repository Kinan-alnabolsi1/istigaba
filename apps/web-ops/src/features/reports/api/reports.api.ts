// Dispatcher report reads (FR-019, FR-020, FR-022, FR-023) and the S6 workflow mutations.
import type { Schema } from '@istigaba/api-types';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api';
import { commaParams } from '../../../lib/query';

export type ReportSummary = Schema<'OperationsReportSummary'>;
export type ReportDetail = Schema<'OperationsReport'>;
export type ReportStatus = Schema<'ReportStatus'>;
export type Severity = Schema<'SeverityLevel'>;
export type ReportSource = Schema<'ReportSource'>;
export type Attachment = Schema<'AttachmentOut'>;
export type SortOrder = 'priority' | 'created_at' | '-created_at';

export const REPORTS_KEY = ['operations', 'reports'] as const;
export const REPORTS_PER_PAGE = 10;
export const OPEN_STATUSES: readonly ReportStatus[] = [
  'received',
  'under_review',
  'assigned',
  'en_route',
  'on_site',
  'mission_completed',
];

export interface ReportFilters {
  status: '' | 'open' | ReportStatus;
  category: string;
  severity: '' | Severity;
  source: '' | ReportSource;
  area: string;
  from: string;
  to: string;
  sort: SortOrder;
  page: number;
}

export const EMPTY_FILTERS: ReportFilters = {
  status: '',
  category: '',
  severity: '',
  source: '',
  area: '',
  from: '',
  to: '',
  sort: 'priority',
  page: 1,
};

/** `datetime-local` value (local wall time) → RFC3339 instant with an explicit offset. */
export function toInstant(local: string): string | undefined {
  if (!local) return undefined;
  const date = new Date(local);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function useOperationsReports(f: ReportFilters, perPage = REPORTS_PER_PAGE) {
  const from = toInstant(f.from);
  const to = toInstant(f.to);
  return useQuery({
    queryKey: [...REPORTS_KEY, 'list', f, perPage],
    queryFn: () =>
      api.request('get', '/operations/reports', {
        query: {
          sort: f.sort,
          page: f.page,
          per_page: perPage,
          ...(f.status ? { status: [f.status] } : {}),
          ...(f.category ? { category: f.category } : {}),
          ...(f.severity ? { severity: f.severity } : {}),
          ...(f.source ? { source: f.source } : {}),
          ...(f.area.trim() ? { administrative_area: f.area.trim() } : {}),
          ...(from ? { created_from: from } : {}),
          ...(to ? { created_to: to } : {}),
        },
        config: commaParams,
      }),
    placeholderData: keepPreviousData,
  });
}

/** Open reports in advisory order for the live-map queue (design p02). */
export function useOpenQueue() {
  return useQuery({
    queryKey: [...REPORTS_KEY, 'queue'],
    queryFn: () =>
      api.request('get', '/operations/reports', {
        query: { status: ['open'], sort: 'priority', per_page: 100 },
        config: commaParams,
      }),
  });
}

export function useOperationsReport(reportId: string) {
  return useQuery({
    queryKey: [...REPORTS_KEY, 'detail', reportId],
    queryFn: () => api.request('get', '/operations/reports/{reportId}', { path: { reportId } }),
    retry: false,
  });
}

const REPORT_TYPES_QUERY = {
  queryKey: ['report-types', 'all'],
  queryFn: async () =>
    (await api.request('get', '/report-types', { query: { purpose: 'all' } })).data,
  staleTime: 5 * 60_000,
};

/** Every type, SOS included (S2 `purpose=all`): the category filter and the suggested authority. */
export function useReportCategories() {
  return useQuery({
    ...REPORT_TYPES_QUERY,
    select: (types) => [...new Set(types.map((type) => type.category))],
  });
}

/** Suggested authority for a type id (FR-008), from the same cached catalog. */
export function useSuggestedAuthority(typeId: number | undefined) {
  return useQuery({
    ...REPORT_TYPES_QUERY,
    enabled: typeId !== undefined,
    select: (types) => types.find((type) => type.id === typeId)?.responsible_authority ?? null,
  });
}
/**
 * Fetches an attachment through the authenticated client (Bearer + signed link). Refuses any URL
 * outside the API origin and the expected audience path, so the token never leaves the API (S3 Q5).
 */
export async function fetchAttachment(downloadUrl: string, reportId: string): Promise<Blob> {
  const base = new URL(api.http.defaults.baseURL ?? '', window.location.origin);
  const url = new URL(downloadUrl, base);
  const expectedPath = `${base.pathname.replace(/\/$/, '')}/operations/reports/${reportId}/attachments/`;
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

// ---- S6 workflow (FR-023, FR-024, FR-028). Each success refreshes every report query (list, queue, detail,
// map); a 409 refreshes too, so the page shows the report's current state.

export type ReportUpdate = Schema<'UpdateReportRequest'>;

function useReportMutation<TVariables>(
  reportId: string,
  run: (variables: TVariables) => Promise<ReportDetail>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (report) => {
      queryClient.setQueryData([...REPORTS_KEY, 'detail', reportId], report);
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: REPORTS_KEY }),
        queryClient.invalidateQueries({ queryKey: ['operations', 'map'] }),
      ]);
    },
  });
}

export function useStartReview(reportId: string) {
  return useReportMutation<void>(reportId, () =>
    api.request('post', '/operations/reports/{reportId}/review', { path: { reportId } }),
  );
}

export function useUpdateReport(reportId: string) {
  return useReportMutation<ReportUpdate>(reportId, (body) =>
    api.request('patch', '/operations/reports/{reportId}', { path: { reportId }, body }),
  );
}

export function useCloseReport(reportId: string) {
  return useReportMutation<string>(reportId, (closeReason) =>
    api.request('post', '/operations/reports/{reportId}/close', {
      path: { reportId },
      body: { close_reason: closeReason },
    }),
  );
}

/** Manual report types (no SOS, D-25) for the edit dialog's type select. */
export function useManualReportTypes(enabled: boolean) {
  return useQuery({
    queryKey: ['report-types', 'manual_report'],
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async () =>
      (await api.request('get', '/report-types', { query: { purpose: 'manual_report' } })).data,
  });
}
