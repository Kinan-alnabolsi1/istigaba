// Field action reports of one assignment (openapi.yaml: submitFieldAction, listFieldActions; FR-033).
// Allowed while the assignment is on_site or mission_completed (D-04); the server decides and answers
// 409 for a cancelled assignment. Ownership is enforced by the server (another unit's id is 404).
// Kept apart from missionsApi, whose surface is pinned to the read side and the three transitions.
import type { Schema } from '@istigaba/api-types';
import { api } from '../../../lib/api';

export type FieldAction = Schema<'FieldAction'>;

/** A local file to send as the contract's single optional `attachment` part. */
export interface ActionAttachment {
  uri: string;
  name: string;
  mimeType: string;
}

export interface SubmitFieldActionInput {
  action_taken: string;
  attachment?: ActionAttachment;
}

export const fieldActionsApi = {
  /** listFieldActions (x-required-permissions assignment.view_own). Order as the server sends it. */
  async list(assignmentId: string): Promise<FieldAction[]> {
    const response = await api.request('get', '/field/assignments/{assignmentId}/actions', {
      path: { assignmentId },
    });
    return response.data;
  },

  /**
   * submitFieldAction (x-required-permissions mission.update): the contract body is multipart only
   * (SubmitFieldActionRequest). Sent through the shared client's Axios instance so auth, refresh,
   * Accept-Language and error normalisation stay the same; `onProgress` gets the percent sent.
   */
  async submit(
    assignmentId: string,
    input: SubmitFieldActionInput,
    onProgress?: (percent: number) => void,
  ): Promise<FieldAction> {
    const form = new FormData();
    form.append('action_taken', input.action_taken);
    if (input.attachment) {
      // React Native's FormData takes a { uri, name, type } file descriptor instead of a Blob.
      form.append('attachment', {
        uri: input.attachment.uri,
        name: input.attachment.name,
        type: input.attachment.mimeType,
      } as unknown as Blob);
    }
    const response = await api.http.post<FieldAction>(
      `/field/assignments/${encodeURIComponent(assignmentId)}/actions`,
      form,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (event) => {
          if (onProgress && event.total) {
            onProgress(Math.round((event.loaded * 100) / event.total));
          }
        },
      },
    );
    return response.data;
  },
};
