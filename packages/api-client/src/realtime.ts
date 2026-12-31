// Realtime (S6, docs/api/REALTIME_EVENTS.md): channel authorization through the shared Axios instance and the
// typed event envelope. No WebSocket library here: each app creates its own Echo/pusher-js client and passes
// `authorizeChannel` as the custom authorizer, so apps never call Axios or fetch directly (CLAUDE.md §9).
import type { AxiosInstance } from 'axios';
import type { components } from '@istigaba/api-types';

/**
 * `POST /broadcasting/auth` lives at the API origin, outside `/api/v1` (S6-D5). Derived from the client's
 * `baseURL` (e.g. `http://127.0.0.1:8000/api/v1` → `http://127.0.0.1:8000/broadcasting/auth`).
 */
export function broadcastingAuthUrl(baseURL: string): string {
  const url = new URL(
    baseURL,
    typeof window === 'undefined' ? 'http://localhost' : window.location.href,
  );
  const path = url.pathname.replace(/\/+$/, '').replace(/\/api\/v\d+$/, '');
  return `${url.origin}${path}/broadcasting/auth`;
}

export interface ChannelAuthorization {
  auth: string;
}

/**
 * Asks the API to sign a private channel subscription with the caller's Bearer token (the client's
 * interceptors add it and refresh it on 401). Rejects with the normalized `ApiError` on 401/403.
 */
export async function authorizeChannel(
  http: AxiosInstance,
  params: { socketId: string; channelName: string },
): Promise<ChannelAuthorization> {
  const baseURL = http.defaults.baseURL ?? '';
  const response = await http.post<ChannelAuthorization>(
    broadcastingAuthUrl(baseURL),
    { socket_id: params.socketId, channel_name: params.channelName },
    { baseURL: '' },
  );
  return response.data;
}

/** Private channel names as the server authorizes them (S6-D6). Echo's `private()` adds `private-`. */
export const REALTIME_CHANNELS = {
  operations: 'operations',
  reportChat: (reportId: string) => `report-chat.${reportId}`,
  user: (userId: string) => `user.${userId}`,
  fieldUnit: (fieldUnitId: number) => `field-unit.${fieldUnitId}`,
} as const;

/** Event names as sent (`broadcastAs`); with Echo listen with a leading dot, e.g. `.report.created`. */
export const REALTIME_EVENTS = {
  reportCreated: 'report.created',
  alertCreated: 'alert.created',
  geographicAlertReceived: 'geographic_alert.received',
  chatMessageCreated: 'chat.message.created',
  reportStatusChanged: 'report.status_changed',
  notificationCreated: 'notification.created',
  assignmentCreated: 'assignment.created',
  assignmentReassigned: 'assignment.reassigned',
  assignmentStatusChanged: 'assignment.status_changed',
  fieldActionCreated: 'field_action.created',
  fieldUnitUpdated: 'field_unit.updated',
} as const;

export type RealtimeEventName = (typeof REALTIME_EVENTS)[keyof typeof REALTIME_EVENTS];

/** The WebSocket `data` is this whole envelope (S6-D7). De-duplicate by `event_id`. */
export interface RealtimeEnvelope<TName extends string, TData> {
  event: TName;
  event_id: string;
  occurred_at: string;
  data: TData;
}

type ReportStatus = components['schemas']['ReportStatus'];
type Severity = components['schemas']['SeverityLevel'];
type GeoPoint = components['schemas']['GeoPoint'];

/** `report.created` on `private-operations` (§3.1). No reporter name or phone in events (S6-D4). */
export interface OperationsReportCreatedData {
  id: string;
  source: components['schemas']['ReportSource'];
  report_type: { id: number; category: string; name: string };
  reporter: { is_anonymous: true; display_name: 'Anonymous Reporter' } | { is_anonymous: false };
  severity: Severity | null;
  priority_score: number | null;
  status: ReportStatus;
  administrative_area: string | null;
  location: GeoPoint | null;
  location_text: string | null;
  waiting_seconds: number;
  created_at: string;
}

/** `report.status_changed` on `private-operations` (§3.2); also sent for map-visible edits (status unchanged). */
export interface OperationsReportStatusChangedData {
  report_id: string;
  status: ReportStatus;
  previous_status: ReportStatus;
  changed_at: string;
  changed_by_role: 'system' | 'Dispatcher' | 'Field Unit Representative' | 'System Administrator';
  severity: Severity | null;
  location: GeoPoint | null;
}

/** `report.status_changed` on the reporter's `private-user.{id}` (§3.2). */
export interface ReporterReportStatusChangedData {
  report_id: string;
  status: ReportStatus;
  changed_at: string;
}

/** `notification.created` on `private-user.{id}` (§3.9): the contract `Notification`. */
export type NotificationCreatedData = components['schemas']['Notification'];

export type OperationsReportCreatedEvent = RealtimeEnvelope<
  'report.created',
  OperationsReportCreatedData
>;
export type OperationsReportStatusChangedEvent = RealtimeEnvelope<
  'report.status_changed',
  OperationsReportStatusChangedData
>;
export type ReporterReportStatusChangedEvent = RealtimeEnvelope<
  'report.status_changed',
  ReporterReportStatusChangedData
>;
export type NotificationCreatedEvent = RealtimeEnvelope<
  'notification.created',
  NotificationCreatedData
>;

// ── S7 (docs/plans/S7.md S7-D15, S7-D18; REALTIME_EVENTS §3.2–3.6) ─────────────────────────────────────────

type MissionStatus = components['schemas']['MissionStatus'];

/** Operations form of `Assignment` in events: `assigned_by` is left out (S7-D18); read it over REST. */
export type OperationsAssignmentEventData = Omit<
  components['schemas']['Assignment'],
  'assigned_by'
>;

/** `assignment.created` on `private-operations` (§3.3). */
export type OperationsAssignmentCreatedEvent = RealtimeEnvelope<
  'assignment.created',
  OperationsAssignmentEventData
>;

/** `assignment.reassigned` on `private-operations` (§3.4). */
export type OperationsAssignmentReassignedEvent = RealtimeEnvelope<
  'assignment.reassigned',
  {
    report_id: string;
    cancelled_assignment: OperationsAssignmentEventData;
    assignment: OperationsAssignmentEventData;
    report_status: 'assigned';
  }
>;

/** `assignment.created` (and `assignment.reassigned` for the new unit) on `private-field-unit.{id}` (§3.3–3.4). */
export type FieldAssignmentCreatedEvent = RealtimeEnvelope<
  'assignment.created' | 'assignment.reassigned',
  components['schemas']['FieldAssignmentSummary']
>;

/** `assignment.reassigned` for the old unit: only the cancellation (§3.4). */
export type FieldAssignmentCancelledEvent = RealtimeEnvelope<
  'assignment.reassigned',
  { assignment_id: string; report_id: string; mission_status: 'cancelled'; cancelled_at: string }
>;

/** `assignment.created` / `assignment.reassigned` on the reporter's `private-user.{id}`. */
export type ReporterAssignmentEvent = RealtimeEnvelope<
  'assignment.created' | 'assignment.reassigned',
  { report_id: string; status: 'assigned' }
>;

/** `assignment.status_changed` on `private-operations` and `private-field-unit.{id}` (§3.5; also D-03). */
export type AssignmentStatusChangedEvent = RealtimeEnvelope<
  'assignment.status_changed',
  {
    assignment_id: string;
    report_id: string;
    mission_status: MissionStatus;
    stage_at: string;
    report_status: ReportStatus;
  }
>;

/** `report.status_changed` on `private-field-unit.{id}` (§3.2 field form). */
export type FieldReportStatusChangedEvent = RealtimeEnvelope<
  'report.status_changed',
  {
    report_id: string;
    assignment_id: string;
    status: ReportStatus;
    previous_status: ReportStatus;
    changed_at: string;
  }
>;

/** Operations only (§3.10). Reload the authorized list without pushing field notes. */
export type FieldActionCreatedEvent = RealtimeEnvelope<
  'field_action.created',
  { report_id: string }
>;

/** `field_unit.updated` on `private-operations` (§3.6): the contract `FieldUnit`. */
export type FieldUnitUpdatedEvent = RealtimeEnvelope<
  'field_unit.updated',
  components['schemas']['FieldUnit']
>;

// S9-D1. Shared channel, never carry text or a sender projection.
export type ChatMessageCreatedEvent = RealtimeEnvelope<
  'chat.message.created',
  { id: number; report_id: string }
>;

// FR-012 / FR-027. Only the recipient gets the public alert body and their notification ID.
export type GeographicAlertReceivedEvent = RealtimeEnvelope<
  'geographic_alert.received',
  components['schemas']['AreaAlert'] & { notification_id: string }
>;
export type AlertCreatedEvent = RealtimeEnvelope<'alert.created', { id: string }>;
