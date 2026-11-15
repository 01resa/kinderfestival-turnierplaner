/**
 * Vorab-Analyse: Welche Konflikte sind bei dieser Team-Konstellation
 * mathematisch unvermeidbar? Liefert sprachneutrale Codes, die UI übersetzt sie.
 */
import type { SchedulerTeam } from './schedule';

export type IssueSeverity = 'error' | 'warning' | 'info';

export type FeasibilityIssue =
  | { severity: 'error'; code: 'tooFewTeams'; params: { teams: number } }
  | { severity: 'error'; code: 'noFields'; params: Record<string, never> }
  | { severity: 'info'; code: 'oddTeams'; params: { teams: number } }
  | { severity: 'warning'; code: 'repeatsUnavoidable'; params: { rounds: number; maxRounds: number } }
  | {
      severity: 'warning';
      code: 'conflictsUnavoidableForClub';
      params: { clubId: string; rounds: number; maxRounds: number };
    }
  | { severity: 'warning'; code: 'derbiesEveryRound'; params: { clubId: string; perRound: number } }
  | { severity: 'info'; code: 'unequalByes'; params: { rounds: number; teams: number } }
  | { severity: 'info'; code: 'idleFields'; params: { fields: number; parallel: number } };

export function analyzeFeasibility(
  teams: readonly SchedulerTeam[],
  rounds: number,
  fieldCount: number,
): FeasibilityIssue[] {
  const issues: FeasibilityIssue[] = [];
  const n = teams.length;
  if (n < 2) issues.push({ severity: 'error', code: 'tooFewTeams', params: { teams: n } });
  if (fieldCount < 1) issues.push({ severity: 'error', code: 'noFields', params: {} });
  if (n < 2) return issues;

  const playing = n % 2 === 0 ? n : n - 1;
  if (n % 2 === 1) {
    issues.push({ severity: 'info', code: 'oddTeams', params: { teams: n } });
    if (rounds % n !== 0) issues.push({ severity: 'info', code: 'unequalByes', params: { rounds, teams: n } });
  }

  // Ohne Wiederholung kann jedes Team höchstens n−1 verschiedene Gegner haben.
  // Bei ungerader Zahl ergibt das Kreisverfahren n Runden (eine davon spielfrei).
  const maxRoundsNoRepeat = n % 2 === 0 ? n - 1 : n;
  if (rounds > maxRoundsNoRepeat) {
    issues.push({ severity: 'warning', code: 'repeatsUnavoidable', params: { rounds, maxRounds: maxRoundsNoRepeat } });
  }

  const clubSizes = new Map<string, number>();
  for (const t of teams) clubSizes.set(t.clubId, (clubSizes.get(t.clubId) ?? 0) + 1);

  for (const [clubId, size] of clubSizes) {
    // Gegner außerhalb des eigenen Vereins – mehr Runden erzwingen Derby oder Wiederholung.
    const foreign = n - size;
    const maxRounds = n % 2 === 0 ? foreign : foreign + 1;
    if (size > 1 && rounds > maxRounds && maxRounds < maxRoundsNoRepeat) {
      issues.push({ severity: 'warning', code: 'conflictsUnavoidableForClub', params: { clubId, rounds, maxRounds } });
    }
    // Stellt ein Verein mehr als die Hälfte der spielenden Teams, gibt es in jeder Runde Derbys.
    // Bei ungerader Teamzahl kann das Spielfrei an ein Team dieses Vereins gehen.
    const clubPlaying = n % 2 === 1 ? size - 1 : size;
    const perRound = Math.ceil((clubPlaying - (playing - clubPlaying)) / 2);
    if (perRound > 0) {
      issues.push({ severity: 'warning', code: 'derbiesEveryRound', params: { clubId, perRound } });
    }
  }

  const parallel = Math.floor(n / 2);
  if (fieldCount > parallel) issues.push({ severity: 'info', code: 'idleFields', params: { fields: fieldCount, parallel } });

  return issues;
}
