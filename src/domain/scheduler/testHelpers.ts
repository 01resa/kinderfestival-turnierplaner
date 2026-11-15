/** Gemeinsame Hilfsfunktionen für die Scheduler-Tests. */
import { expect } from 'vitest';
import type { Match, TournamentConfig } from '../model';
import { generateSchedule, type SchedulerInput, type SchedulerTeam } from './schedule';

export const config: TournamentConfig = {
  rounds: 5,
  gameDurationMin: 10,
  breakMin: 3,
  start: '2026-11-21T10:30',
  seed: 1,
};

/** Erzeugt Teams aus einer Liste von Vereinsgrößen, z. B. [2, 1, 1] ⇒ A I, A II, B, C. */
export function teamsFor(clubSizes: number[]): SchedulerTeam[] {
  return clubSizes.flatMap((size, c) =>
    Array.from({ length: size }, (_, i) => ({ id: `c${c}t${i}`, clubId: `c${c}` })),
  );
}

export function input(clubSizes: number[], overrides: Partial<TournamentConfig> = {}, fields = 3): SchedulerInput {
  return {
    teams: teamsFor(clubSizes),
    fieldIds: Array.from({ length: fields }, (_, i) => `f${i}`),
    config: { ...config, ...overrides },
  };
}

/** Strukturelle Invarianten, die jeder Spielplan erfüllen muss. */
export function assertValid(result: ReturnType<typeof generateSchedule>, inp: SchedulerInput) {
  const teamIds = new Set(inp.teams.map((t) => t.id));
  const bySlot = new Map<number, Match[]>();
  for (const m of result.matches) {
    expect(teamIds.has(m.homeTeamId)).toBe(true);
    expect(teamIds.has(m.awayTeamId)).toBe(true);
    expect(m.homeTeamId).not.toBe(m.awayTeamId);
    expect(inp.fieldIds).toContain(m.fieldId);
    bySlot.set(m.slot, [...(bySlot.get(m.slot) ?? []), m]);
  }
  for (const games of bySlot.values()) {
    // keine Feld-Doppelbelegung
    const fields = games.map((g) => g.fieldId);
    expect(new Set(fields).size).toBe(fields.length);
    // kein Team gleichzeitig auf zwei Feldern
    const players = games.flatMap((g) => [g.homeTeamId, g.awayTeamId]);
    expect(new Set(players).size).toBe(players.length);
    // alle Spiele eines Fensters starten gleichzeitig
    expect(new Set(games.map((g) => g.start)).size).toBe(1);
  }
  // jedes Team spielt pro Runde höchstens einmal
  for (let r = 1; r <= inp.config.rounds; r++) {
    const players = result.matches.filter((m) => m.round === r).flatMap((m) => [m.homeTeamId, m.awayTeamId]);
    expect(new Set(players).size).toBe(players.length);
  }
  // Reihenfolge pro Team: Runde n vor Runde n+1
  for (const id of teamIds) {
    const own = result.matches.filter((m) => m.homeTeamId === id || m.awayTeamId === id);
    const rounds = own.map((m) => m.round);
    expect(rounds).toEqual([...rounds].sort((a, b) => a - b));
  }
}
