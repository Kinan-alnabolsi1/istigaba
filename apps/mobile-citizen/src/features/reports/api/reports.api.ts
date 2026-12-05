// Report endpoints used by the create flow (openapi.yaml: listReportTypes, createManualReport).
import type { Schema } from '@istigaba/api-types';
import { api } from '../../../lib/api';

export type ReportType = Schema<'ReportType'>;
export type CreateManualReportRequest = Schema<'CreateManualReportRequest'>;
export type CitizenReport = Schema<'CitizenReport'>;

export const reportsApi = {
  /** Manual-report types only: the server leaves out the SOS type (D-25). */
  async listTypes(): Promise<ReportType[]> {
    const response = await api.request('get', '/report-types', {
      query: { purpose: 'manual_report' },
    });
    return response.data;
  },

  /** JSON body (no attachments). No Idempotency-Key: the contract has none for manual reports. */
  create(body: CreateManualReportRequest): Promise<CitizenReport> {
    return api.request('post', '/me/reports', { body });
  },
};
