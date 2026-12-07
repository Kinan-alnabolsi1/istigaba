// Missions of the signed-in representative's unit (openapi.yaml: listFieldAssignments, FR-031;
// x-required-roles Field Unit Representative, x-required-permissions assignment.view_own). Ownership
// is enforced by the server: only assignments of the caller's unit are returned.
import type { operations, Schema } from '@istigaba/api-types';
import { api } from '../../../lib/api';

export type MissionSummary = Schema<'FieldAssignmentSummary'>;
export type MissionDetail = Schema<'FieldAssignment'>;
export type MissionAttachment = Schema<'AttachmentOut'>;
export type GeoPoint = Schema<'GeoPoint'>;
export type MissionStatus = Schema<'MissionStatus'>;
export type Severity = Schema<'SeverityLevel'>;
export type MissionUpdate = Schema<'MissionUpdateResult'>;
export type ListFieldAssignmentsQuery = NonNullable<
  operations['listFieldAssignments']['parameters']['query']
>;

export interface MissionPage {
  data: MissionSummary[];
  meta: Schema<'PageMeta'>;
}

export const missionsApi = {
  /** `active=true`: not cancelled and not mission_completed. No sort parameter (S7-G3). */
  list(query: ListFieldAssignmentsQuery): Promise<MissionPage> {
    return api.request('get', '/field/assignments', { query });
  },
  /**
   * getFieldAssignment (FR-031): one assignment of the caller's unit; any other id is 404
   * (x-ownership). Anonymous reports carry `ReporterAnonymous` only (H1).
   */
  get(assignmentId: string): Promise<MissionDetail> {
    return api.request('get', '/field/assignments/{assignmentId}', { path: { assignmentId } });
  },
  // Mission transitions (FR-032, FR-038; x-required-permissions mission.update). One explicit POST per
  // step, no body, no generic status call (STATE_TRANSITIONS.md rows 3–5). Each is valid only from the
  // previous step of the caller's active assignment: otherwise 409 invalid_state_transition /
  // assignment_not_active; another unit's id is 404. A repeated call is 409, never a silent duplicate.
  /** markEnRoute: assigned → en_route. */
  markEnRoute(assignmentId: string): Promise<MissionUpdate> {
    return api.request('post', '/field/assignments/{assignmentId}/en-route', {
      path: { assignmentId },
    });
  },
  /** markOnSite: en_route → on_site. */
  markOnSite(assignmentId: string): Promise<MissionUpdate> {
    return api.request('post', '/field/assignments/{assignmentId}/on-site', {
      path: { assignmentId },
    });
  },
  /** markMissionCompleted: on_site → mission_completed (terminal for the unit). */
  markMissionCompleted(assignmentId: string): Promise<MissionUpdate> {
    return api.request('post', '/field/assignments/{assignmentId}/complete', {
      path: { assignmentId },
    });
  },
};
