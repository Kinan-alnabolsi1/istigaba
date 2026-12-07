// Missions of the signed-in representative's unit (openapi.yaml: listFieldAssignments, FR-031;
// x-required-roles Field Unit Representative, x-required-permissions assignment.view_own). Ownership
// is enforced by the server: only assignments of the caller's unit are returned.
import type { operations, Schema } from '@istigaba/api-types';
import { api } from '../../../lib/api';

export type MissionSummary = Schema<'FieldAssignmentSummary'>;
export type MissionStatus = Schema<'MissionStatus'>;
export type Severity = Schema<'SeverityLevel'>;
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
};
