# Real-time Events (v1.0)

WebSocket events are **separate from the REST contract**. REST remains the source of truth; events only tell connected clients that something changed so they can update the map, lists and notification badges (NFR-002, NFR-004). Every event payload can be rebuilt from a REST read, so a client that missed events resynchronises with REST (`after_id`, pagination, `GET /me/notifications`).

Labels: **[C]** required by the SRS/ERD explanation, **[R]** design recommendation; all former open points were approved on 2026-11-14 (see `API_DESIGN_DECISIONS.md`).

## 1. Transport and channel model [R]

| Item | Design |
|---|---|
| Protocol | WebSocket over TLS (`wss`), NFR-008. Specific library/server is a design-document decision. |
| Authentication | Same access token as REST, presented when the connection/subscription is opened. Subscriptions require a valid token. See S6-D8 below for already-open sockets. |
| Authorisation | **Every channel subscription is authorised by the backend** with the same RBAC, ownership and `is_active` rules as REST. The client cannot choose arbitrary channels. |
| Delivery | Events are broadcast **only after the database transaction commits** (after-commit hook). A rolled-back change never produces an event. |
| Ordering / duplicates | At-least-once. Each event carries `event_id` (UUID) and `occurred_at`; consumers de-duplicate by `event_id` and may use the entity id plus REST to reconcile. |
| Envelope | `{ "event": "<name>", "event_id": "<uuid>", "occurred_at": "<RFC3339 UTC>", "data": { ... } }` |
| Payload policy | Minimal: identifiers, status, and the **audience-specific projection** of the entity. Never a field the audience could not obtain from the corresponding REST schema. |

### 1.1 Implementation (S6, `docs/plans/S6.md`)

| Item | Implemented |
|---|---|
| Server | Laravel Reverb (Pusher protocol v7). Local `ws://127.0.0.1:8080/app/<key>`; production `wss` on 443 behind the reverse proxy. Client events are refused. |
| Channel authorization | `POST /broadcasting/auth` at the API origin, **outside `/api/v1` and outside `openapi.yaml`** (a transport endpoint, S6-D5). Bearer access token; body `socket_id` + `channel_name`; 200 `{auth}`; 401 without a valid token; 403 for any channel the caller may not join or a name without `private-`. Rate limit: the authenticated default. |
| Re-authorization | At every subscription (also after a reconnect). An open socket is not closed when the access token expires (S6-D8). |
| Event name | `broadcastAs()` = the dotted name below (Echo: listen with a leading dot, e.g. `.report.created`). |
| Wire data | The whole envelope `{event, event_id, occurred_at, data}` (S6-D7). |
| Delivery | `ShouldDispatchAfterCommit`, queue `broadcasts` (`php artisan queue:work --queue=broadcasts,...`). A failed broadcast is retried 5 times (backoff 2, 5, 10, 30 s) with the same `event_id` (S7 check); a client offline at that moment resyncs over REST after reconnecting. |
| Client helpers | `authorizeChannel`, `broadcastingAuthUrl`, `REALTIME_CHANNELS`, `REALTIME_EVENTS` and the payload types in `@istigaba/api-client`. |
| Implemented events (S6) | `report.created` (manual, SOS), `report.status_changed` (review, close, edits; operations and reporter forms), `notification.created`. |
| Implemented events (S7, `docs/plans/S7.md` S7-D15) | `assignment.created`, `assignment.reassigned`, `assignment.status_changed`, `field_unit.updated`, and `report.status_changed` in its field form on `private-field-unit.{id}` (mission steps and early closure). Alerts follow in S10. |
| Implemented event (S9-D1) | `chat.message.created` on the private report channel only (§3.8). |
| S7-D18 | Operations assignment payloads omit `assigned_by` (§2 rule 2 wins over §3.3, as S6-D4 did for the reporter); clients read it over REST. |

### Private channels

| Channel | Who may subscribe | Purpose |
|---|---|---|
| `private-user.{userId}` | that user only | personal notifications, geographic alerts, report updates for the reporter |
| `private-operations` | Dispatcher (and only when active) | live report map/list, assignments, unit changes, alerts history |
| `private-field-unit.{fieldUnitId}` | Field Unit Representatives whose `users.field_unit_id` equals the id | new/cancelled assignments, report changes affecting the unit |
| `private-report-chat.{reportId}` | Active Dispatcher with `chat.use` or the active Citizen who owns this report | ID-only activity for the viewed report |

There is no public channel. Administrators subscribe to no operational channel (they have no operational data access, D-21b).

## 2. Privacy rules for all events [C]

1. **Identity-free by construction.** Operations and field projections preserve the anonymous reporter label wherever shown. Report chat events carry only the report and message IDs in `data`. No identity or message projection is broadcast.
2. Never included in any event: `reporter_id`, `sender_id`, `user_id`, name, email, phone, `last_known_location` of any user, `file_url`, audio references, password/token data, revealed identities (the identity-reveal result is **never** pushed through real time).
3. The reporter's own events use `private-user.{userId}` and are limited to that reporter's data. An event is never copied to another user's channel with different content.
4. Event names and bodies must not embed free text that could reveal an anonymous reporter to operators beyond what the REST schema already contains (D-22).
5. Clients must leave channels and clear cached data on sign-out or loss of access. S6-D8 limits enforcement on existing connections until disconnect. Both re-subscription and REST check current access.

## 3. Events

### 3.1 `report.created`
| | |
|---|---|
| Trigger | A report row is committed: `createManualReport`, `createSosReport` or `confirmAiDraft` |
| Recipients | `private-operations` |
| Payload | `data`: the `OperationsReportSummary` fields (id, source, report_type, severity, priority_score, status=`received`, administrative_area, location, location_text, waiting_seconds, created_at) with a reduced `reporter` object: `{"is_anonymous": true, "display_name": "Anonymous Reporter"}` or `{"is_anonymous": false}` (no name, no phone; section 2 rule 2, S6-D4, owner-confirmed 2026-12-11). Clients read the reporter's name over REST. |
| Privacy | Anonymous reports carry `ReporterAnonymous` only. **S6-D4:** rule 2 of section 2 wins over the summary shape: an identified reporter is sent as `{"is_anonymous": false}` only (no `display_name`, no `phone`); clients read the name over REST. |
| Related REST | `getOperationsReport`, `listOperationsReports`, `getOperationsMapReports` |
| FR/NFR | FR-019, FR-023, NFR-002, NFR-004 |

### 3.2 `report.status_changed`
| | |
|---|---|
| Trigger | Any report status change: `startReportReview`, `assignReport`, `reassignReport`, mission transitions, `closeReport`; also report data edits that change map-visible fields (`updateOperationsReport`) |
| Recipients | `private-operations`; `private-field-unit.{id}` of the unit with the active assignment; `private-user.{reporterId}` (reporter, own projection) |
| Payload (operations) | `{ report_id, status, previous_status, changed_at, changed_by_role, severity, location }` |
| Payload (field, S7) | `{ report_id, assignment_id, status, previous_status, changed_at }` on the unit holding the assignment (mission steps and D-03) |
| Payload (reporter) | `{ report_id, status, changed_at }` only (no staff identity, no notes) |
| Privacy | `changed_by` staff identity is sent only to operations; not to the reporter; no reporter fields at all |
| Related REST | `getOperationsReport`, `getMyReport`, `getFieldAssignment` |
| FR/NFR | FR-010, FR-019, FR-032, NFR-002 |

### 3.3 `assignment.created`
| | |
|---|---|
| Trigger | Commit of `assignReport` or of the new assignment in `reassignReport` |
| Recipients | `private-operations`; `private-field-unit.{newUnitId}`; `private-user.{reporterId}` (as a generic update) |
| Payload (operations) | `data: Assignment` **without `assigned_by`** (S7-D18) |
| Payload (field unit) | `data: FieldAssignmentSummary` (report type, severity, status, location, reporter object per `FieldReporter`) |
| Payload (reporter) | `{ report_id, status: "assigned" }` |
| Privacy | Field payload applies the anonymisation rules; no chat or AI text |
| Related REST | `listFieldAssignments`, `getFieldAssignment`, `getActiveAssignment` |
| FR | FR-026, FR-031, FR-038 |

### 3.4 `assignment.reassigned`
| | |
|---|---|
| Trigger | Commit of `reassignReport` |
| Recipients | `private-operations`; `private-field-unit.{oldUnitId}` (cancellation); `private-field-unit.{newUnitId}`; `private-user.{reporterId}` |
| Payload | operations: `{ report_id, cancelled_assignment: Assignment, assignment: Assignment, report_status }` (both without `assigned_by`, S7-D18); old unit: `{ assignment_id, report_id, mission_status: "cancelled", cancelled_at }`; new unit: same as `assignment.created`; reporter: `{ report_id, status: "assigned" }` |
| Privacy | As 3.3. The old unit receives no information beyond what it already had |
| Related REST | `listReportAssignments`, `getActiveAssignment` |
| FR | FR-026 (and ERD reassignment, D-02) |

### 3.5 `assignment.status_changed` (field unit status update)
| | |
|---|---|
| Trigger | Commit of `markEnRoute`, `markOnSite`, `markMissionCompleted`; also an early `closeReport` that cancels the active assignment (D-03, S7-G6: `mission_status: cancelled`, `report_status: closed`) |
| Recipients | `private-operations`; `private-field-unit.{unitId}` (other representatives of the same unit) |
| Payload | `{ assignment_id, report_id, mission_status, stage_at, report_status }` |
| Privacy | No personal data |
| Related REST | `getActiveAssignment`, `getFieldAssignment` |
| FR/NFR | FR-032, NFR-002 |

### 3.6 `field_unit.updated`
| | |
|---|---|
| Trigger | `updateMyFieldUnit` (availability or location) or administrator `updateFieldUnit` / `createFieldUnit` |
| Recipients | `private-operations` |
| Payload | `data: FieldUnit` (id, name, unit_type, availability, location, location_updated_at) |
| Privacy | Field-unit location only; citizen locations are never broadcast |
| Related REST | `listFieldUnits` |
| FR | FR-021 |

### 3.7 `geographic_alert.received`
| | |
|---|---|
| Trigger | Background job of `createGeographicAlert` creates one `notifications` row per eligible recipient (active, consenting, fresh personal location in the circle at send, still active and consenting at delivery) |
| Recipients | `private-user.{userId}` of **each eligible user only** |
| Payload | `data: AreaAlert` plus `notification_id` |
| Privacy | Recipients are not revealed to each other or to the sender; the dispatcher gets only `recipient_count` over REST. Users without `location_consent` are never recipients |
| Related REST | `listMyAreaAlerts`, `listMyNotifications` |
| FR | FR-012, FR-027 |

### 3.7b `alert.created`
| | |
|---|---|
| Trigger | Commit of the `geographic_alerts` row |
| Recipients | `private-operations` |
| Payload | `data: { id: string }` only (alert UUID). Invalidate history and refetch with `alert.view`. The operations channel alone does not authorize alert detail. No creator, message, center or count on this channel (S10-D2). |
| Related REST | `listGeographicAlerts` |

### 3.8 `chat.message.created`
| | |
|---|---|
| Trigger | Commit of `sendMyReportChatMessage` or `sendOperatorChatMessage` |
| Recipients | One copy to `private-report-chat.{reportId}` only. The active owner and permitted dispatchers receive the same activity signal. |
| Envelope data | `{ "id": 42, "report_id": "7d1c2b8e-4a5b-4c6d-8e7f-90a1b2c3d4e5" }`. No text, identity or sender role. No persisted notification (D-22b). |
| Client | Use `REALTIME_CHANNELS.reportChat(reportId)` with Echo private and listen for `.chat.message.created`. Coalesce hints and re-read on subscription success, reconnect and foreground. Leave on navigation or sign-out. Deduplicate by event ID and merge rows by message ID. |
| Recovery | Advance `after_id` from ordered GET results only. A POST result or out-of-order hint may overtake an earlier message. Refresh report status separately on closure. |
| Privacy | Only authenticated REST returns `ChatMessageOperations` or `ChatMessageCitizen`. Anonymous citizens have the fixed operations label. Citizens never receive dispatcher identity (D-20). |
| Related REST | `listReportChatMessages`, `listMyReportChatMessages` |
| FR | FR-025 |

### 3.9 `notification.created`
| | |
|---|---|
| Trigger | A `notifications` row is committed (status update, assignment, closure, geographic alert) |
| Recipients | `private-user.{notification.user_id}` only |
| Payload | `data: Notification` (id, type, report_id, alert_id, title, body, is_read=false, created_at), with the stored Arabic text; `listMyNotifications` returns system texts in the request language (S6-D9) |
| Privacy | Reporter notifications reach only the reporter, also for anonymous reports (FR-038); bodies contain no identity and no staff names |
| Related REST | `listMyNotifications`, `markNotificationRead` |
| FR | FR-011, FR-038 |

### 3.10 `field_action.created`

| Detail | Value |
|---|---|
| Trigger | Successful commit of `submitFieldAction` while on site or after mission completion, before report closure |
| Recipient | `private-operations` only |
| Payload | `data: { report_id: string }` in the standard envelope |
| Consumer | Invalidate only that report's field-action list. Read the authorized projection through REST. Refresh on reconnect as for other dispatch data. |
| Privacy | No notes, attachment metadata, operator identity, unit or reporter information. No notification, status mutation or timeline entry. |
| FR | FR-033, NFR-013 |

## 4. Event matrix

| Event | operations | field unit | reporter | other users |
|---|:-:|:-:|:-:|:-:|
| `report.created` | x | | | |
| `report.status_changed` | x | x (assigned unit) | x | |
| `assignment.created` | x | x (new unit) | x | |
| `assignment.reassigned` | x | x (old and new) | x | |
| `assignment.status_changed` | x | x (same unit) | | |
| `field_action.created` | x | | | |
| `field_unit.updated` | x | | | |
| `geographic_alert.received` | | | | x (eligible only) |
| `alert.created` | x | | | |
| `chat.message.created` | x | | x | |
| `notification.created` | | | x | x (own only) |

## 5. REST operations that are not events [C]

Event-like requirements that are intentionally **not** modelled as REST endpoints: pushing map updates (FR-019), pushing alerts (FR-027), live chat delivery (FR-025), live notification delivery (FR-011/038). The REST operations only create or read the underlying data.

## 6. Open point: mobile push

SRS section 2.1 names a notification service, but the ERD (DBML confirmed) has no device-token entity, so operating-system push notifications (for a closed app) cannot be addressed to a device. This contract covers in-app notifications plus WebSocket delivery only. Push delivery needs an approved ERD addition (see D-32).
