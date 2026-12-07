// Ordering and display helpers for mission cards.
import type { MissionSummary, Severity } from './api/missions.api';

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

/** "#0B9F2C4A": the first 8 characters of the report id, upper case (as in the citizen app). */
export function shortId(reportId: string): string {
  return reportId.slice(0, 8).toUpperCase();
}

/** A display string, or null when missing, empty or only spaces (never "null" on screen). */
export function presentText(value: string | null | undefined): string | null {
  const text = value?.trim();
  return text ? text : null;
}
