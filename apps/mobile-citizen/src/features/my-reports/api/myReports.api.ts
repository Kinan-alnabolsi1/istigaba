// Read side of the citizen's own reports (openapi.yaml: listMyReports, getMyReport).
import type { operations, Schema } from '@istigaba/api-types';
import { api } from '../../../lib/api';

export type ReportStatus = Schema<'ReportStatus'>;
export type CitizenReportSummary = Schema<'CitizenReportSummary'>;
export type CitizenReport = Schema<'CitizenReport'>;
export type TimelineEntry = Schema<'CitizenTimelineEntry'>;
export type AttachmentOut = Schema<'AttachmentOut'>;
export type ListMyReportsQuery = NonNullable<operations['listMyReports']['parameters']['query']>;

export interface ReportPage {
  data: CitizenReportSummary[];
  meta: Schema<'PageMeta'>;
}

/**
 * Query string for the contract's `style: form, explode: false` arrays: `status=a,b`. Axios would
 * send `status[]=a&status[]=b` by default.
 */
export function serializeQuery(params: Record<string, unknown>): string {
  return Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => {
      const text = Array.isArray(value)
        ? value.map((item) => encodeURIComponent(String(item))).join(',')
        : encodeURIComponent(String(value));
      return `${encodeURIComponent(key)}=${text}`;
    })
    .join('&');
}

export const myReportsApi = {
  list(query: ListMyReportsQuery): Promise<ReportPage> {
    return api.request('get', '/me/reports', {
      query,
      config: { paramsSerializer: { serialize: serializeQuery } },
    });
  },

  /** 404 when the report is not the caller's. */
  get(reportId: string): Promise<CitizenReport> {
    return api.request('get', '/me/reports/{reportId}', { path: { reportId } });
  },
};
