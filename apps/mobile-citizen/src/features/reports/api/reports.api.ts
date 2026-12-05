// Report endpoints used by the create flow (openapi.yaml: listReportTypes, createManualReport).
import type { Schema } from '@istigaba/api-types';
import { api } from '../../../lib/api';
import type { LocalAttachment } from '../attachment-limits';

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

  /**
   * Multipart body with Laravel-style field names (S3 gap G1, to be confirmed by Track A):
   * `location[latitude]`, `location[longitude]`, `is_anonymous` = 1/0 and `attachments[]`.
   * Sent through the shared client's Axios instance so headers, refresh and errors stay the same.
   */
  async createWithAttachments(
    body: CreateManualReportRequest,
    attachments: readonly LocalAttachment[],
    onProgress: (percent: number) => void,
  ): Promise<CitizenReport> {
    const form = new FormData();
    form.append('report_type_id', String(body.report_type_id));
    form.append('description', body.description);
    if (body.location_text !== undefined) form.append('location_text', body.location_text);
    if (body.location) {
      form.append('location[latitude]', String(body.location.latitude));
      form.append('location[longitude]', String(body.location.longitude));
    }
    form.append('is_anonymous', body.is_anonymous ? '1' : '0');
    for (const file of attachments) {
      // React Native's FormData takes a { uri, name, type } file descriptor instead of a Blob.
      form.append('attachments[]', {
        uri: file.uri,
        name: file.name,
        type: file.mimeType,
      } as unknown as Blob);
    }
    const response = await api.http.post<CitizenReport>('/me/reports', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (event) => {
        if (event.total) onProgress(Math.round((event.loaded * 100) / event.total));
      },
    });
    return response.data;
  },
};
