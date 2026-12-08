// Ordering and display helpers for mission cards (P1) and the mission detail (P2).
import type {
  GeoPoint,
  MissionDetail,
  MissionStatus,
  MissionSummary,
  Severity,
} from './api/missions.api';

const RANK: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 };

function rank(severity: Severity | null): number {
  return severity === null ? 4 : RANK[severity];
}

/**
 * Client order (owner Q8, S7-G3: the contract has no sort parameter): severity critical → high →
 * medium → low → not set, then the oldest assignment first. Applied to the loaded pages only;
 * returns a new array and keeps rows with equal keys in their server order.
 */
export function sortMissions(missions: readonly MissionSummary[]): MissionSummary[] {
  return missions
    .map((mission, index) => ({ mission, index }))
    .sort(
      (a, b) =>
        rank(a.mission.report.severity) - rank(b.mission.report.severity) ||
        Date.parse(a.mission.assigned_at) - Date.parse(b.mission.assigned_at) ||
        a.index - b.index,
    )
    .map(({ mission }) => mission);
}

/** "0B9F2C4A": the first 8 characters of the report id, upper case (as in the citizen app). */
export function shortId(reportId: string): string {
  return reportId.slice(0, 8).toUpperCase();
}

// Unicode directional isolates (UAX #9). In Arabic text a Latin run such as "#0B9F2C4A" or
// "33.5061, 36.2578" is reordered ("0B9F2C4A#", "36.2578 ,33.5061"); LRI … PDI keeps it LTR.
// `writingDirection` is iOS only, so Android needs the isolate in the string itself.
const LRI = '\u2066';
const PDI = '\u2069';

/** Wraps a Latin run in one LRI … PDI pair; an already isolated run is returned unchanged. */
export function isolateLtr(text: string): string {
  return text.startsWith(LRI) && text.endsWith(PDI) ? text : `${LRI}${text}${PDI}`;
}

/**
 * "#0B9F2C4A" isolated LTR, for display only (cards, detail, field action form). Ids, requests,
 * comparisons and navigation keep the plain report or assignment id.
 */
export function reportReference(reportId: string): string {
  return isolateLtr(`#${shortId(reportId)}`);
}

/** A display string, or null when missing, empty or only spaces (never "null" on screen). */
export function presentText(value: string | null | undefined): string | null {
  const text = value?.trim();
  return text ? text : null;
}

export type StepName = 'assigned' | 'en_route' | 'on_site' | 'completed';
export type StepState = 'done' | 'current' | 'pending';
export interface MissionStep {
  name: StepName;
  at: string | null;
  state: StepState;
}

// How far the mission has moved along the chain assigned → en_route → on_site → completed
// (STATE_TRANSITIONS.md §2). A completed mission has every step done.
const POSITION: Record<Exclude<MissionStatus, 'cancelled'>, number> = {
  assigned: 0,
  en_route: 1,
  on_site: 2,
  mission_completed: 4,
};

/**
 * The four steps of design 03-07 with their times. A cancelled mission (D-01, D-03; no design) has
 * no current step: a step is done when the server recorded its time, otherwise not reached.
 */
export function missionSteps(mission: MissionDetail): MissionStep[] {
  const steps: [StepName, string | null | undefined][] = [
    ['assigned', mission.assigned_at],
    ['en_route', mission.en_route_at],
    ['on_site', mission.on_site_at],
    ['completed', mission.completed_at],
  ];
  const status = mission.mission_status;
  return steps.map(([name, at], index) => {
    let state: StepState;
    if (status === 'cancelled') state = at ? 'done' : 'pending';
    else if (index < POSITION[status]) state = 'done';
    else state = index === POSITION[status] ? 'current' : 'pending';
    return { name, at: at ?? null, state };
  });
}

/** Completed and cancelled missions use the compact view of design 07. */
export function isTerminal(status: MissionStatus): boolean {
  return status === 'mission_completed' || status === 'cancelled';
}

/** Header title key by status (design 03-07; "Cancelled mission" has no design). */
export function detailTitleKey(status: MissionStatus): string {
  switch (status) {
    case 'assigned':
      return 'mobile:missions.detail.titleAssigned';
    case 'en_route':
    case 'on_site':
      return 'mobile:missions.detail.titleActive';
    case 'mission_completed':
      return 'mobile:missions.detail.titleCompleted';
    case 'cancelled':
      return 'mobile:missions.detail.titleCancelled';
  }
}

/**
 * "33.5061, 36.2578": latitude then longitude, Latin digits, 4 decimals as in the design, isolated
 * LTR so the comma stays between them in Arabic. Display only (Directions uses full precision).
 */
export function formatCoordinates(point: GeoPoint): string {
  return isolateLtr(`${point.latitude.toFixed(4)}, ${point.longitude.toFixed(4)}`);
}

/** The one transition the unit may start from a status (STATE_TRANSITIONS.md rows 3–5). */
export type MissionTransition = 'markEnRoute' | 'markOnSite' | 'markMissionCompleted';

const NEXT: Record<MissionStatus, MissionTransition | null> = {
  assigned: 'markEnRoute',
  en_route: 'markOnSite',
  on_site: 'markMissionCompleted',
  mission_completed: null,
  cancelled: null,
};

/** The next step of the strict chain, or null for a completed or cancelled mission. */
export function nextTransition(status: MissionStatus): MissionTransition | null {
  return NEXT[status];
}

/** Field action reports may be added and are listed from on site on (D-04); not when cancelled. */
export function canReportAction(status: MissionStatus): boolean {
  return status === 'on_site' || status === 'mission_completed';
}
