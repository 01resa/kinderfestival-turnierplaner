import { describe, expect, it } from 'vitest';
import type { Match, TournamentConfig } from '../model';
import { diffMinutes } from '../time';
import { analyzeFeasibility } from './feasibility';
import { computePairings, evaluatePairings } from './pairing';
import { generateSchedule, scheduleInputKey, type SchedulerInput, type SchedulerTeam } from './schedule';

const config: TournamentConfig = {
  rounds: 5,
  gameDurationMin: 10,
  breakMin: 3,
  start: '2026-11-21T10:30',
  seed: 1,
};

/** Erzeugt Teams aus einer Liste von Vereinsgrößen, z. B. [2, 1, 1] ⇒ A I, A II, B, C. */
function teamsFor(clubSizes: number[]): SchedulerTeam[] {
  return clubSizes.flatMap((size, c) =>
    Array.from({ length: size }, (_, i) => ({ id: `c${c}t${i}`, clubId: `c${c}` })),
  );
}

function input(clubSizes: number[], overrides: Partial<TournamentConfig> = {}, fields = 3): SchedulerInput {
  return {
    teams: teamsFor(clubSizes),
    fieldIds: Array.from({ length: fields }, (_, i) => `f${i}`),
    config: { ...config, ...overrides },
  };
}

function pairKey(m: Match) {
  return [m.homeTeamId, m.awayTeamId].sort().join('|');
}

/** Strukturelle Invarianten, die jeder Spielplan erfüllen muss. */
function assertValid(result: ReturnType<typeof generateSchedule>, inp: SchedulerInput) {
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

describe('generateSchedule', () => {
  it('ist eine reine Funktion: gleiche Eingabe ergibt gleichen Plan', () => {
    const inp = input([2, 2, 1, 1]);
    expect(generateSchedule(inp)).toEqual(generateSchedule(inp));
  });

  it('liefert bei anderem Seed einen gültigen, ggf. anderen Plan', () => {
    const a = input([1, 1, 1, 1, 1, 1, 1, 1], { seed: 1 });
    const b = input([1, 1, 1, 1, 1, 1, 1, 1], { seed: 99 });
    assertValid(generateSchedule(a), a);
    assertValid(generateSchedule(b), b);
    expect(scheduleInputKey(a)).not.toBe(scheduleInputKey(b));
  });

  it('vermeidet Derbys und Wiederholungen, wenn möglich (8 Teams, 4 Vereine à 2)', () => {
    const inp = input([2, 2, 2, 2]);
    const result = generateSchedule(inp);
    assertValid(result, inp);
    expect(result.summary.derbies).toBe(0);
    expect(result.summary.repeats).toBe(0);
    expect(result.matches).toHaveLength(5 * 4);
    expect(result.stats.every((s) => s.games === 5)).toBe(true);
  });

  it('erzeugt eine vollständige Jeder-gegen-jeden-Runde ohne Wiederholung', () => {
    const inp = input([1, 1, 1, 1, 1, 1], { rounds: 5 });
    const result = generateSchedule(inp);
    assertValid(result, inp);
    expect(result.summary.repeats).toBe(0);
    expect(new Set(result.matches.map(pairKey)).size).toBe(15);
  });

  it('vermeidet Derbys bei typischer Festival-Konstellation (12 Teams, gemischte Vereine)', () => {
    const inp = input([3, 3, 2, 2, 1, 1]);
    const result = generateSchedule(inp);
    assertValid(result, inp);
    expect(result.summary.derbies).toBe(0);
    expect(result.summary.repeats).toBe(0);
  });

  it('markiert unvermeidbare Derbys (ein Verein stellt die Mehrheit)', () => {
    const inp = input([4, 1, 1]);
    const result = generateSchedule(inp);
    assertValid(result, inp);
    // 4 Vereinsteams, nur 2 fremde Gegner: pro Runde mindestens ein Derby
    expect(result.summary.derbies).toBeGreaterThanOrEqual(5);
    const derby = result.matches.find((m) => m.derby)!;
    expect(derby.homeTeamId.slice(0, 2)).toBe(derby.awayTeamId.slice(0, 2));
    expect(result.stats.reduce((sum, s) => sum + s.derbies, 0)).toBe(result.summary.derbies * 2);
  });

  it('markiert unvermeidbare Wiederholungen mit Begegnungszähler', () => {
    const inp = input([1, 1, 1, 1], { rounds: 5 });
    const result = generateSchedule(inp);
    assertValid(result, inp);
    // 4 Teams ⇒ nur 3 Runden ohne Wiederholung möglich
    expect(result.summary.repeats).toBe(4);
    expect(result.matches.filter((m) => m.meeting === 2)).toHaveLength(4);
    expect(result.summary.derbies).toBe(0);
  });

  it('verteilt Spielfrei-Runden bei ungerader Teamzahl fair', () => {
    const inp = input([1, 1, 1, 1, 1, 1, 1], { rounds: 5 });
    const result = generateSchedule(inp);
    assertValid(result, inp);
    expect(result.byes).toHaveLength(5);
    expect(new Set(result.byes.map((b) => b.teamId)).size).toBe(5);
    expect(result.summary.maxGames - result.summary.minGames).toBeLessThanOrEqual(1);
    expect(result.summary.minGames).toBe(4);
    expect(result.summary.maxGames).toBe(5);
  });

  it('berechnet Uhrzeiten aus Start, Spieldauer und Pause', () => {
    const inp = input([1, 1, 1, 1, 1, 1], { rounds: 3 });
    const result = generateSchedule(inp);
    // 6 Teams, 3 Felder ⇒ 1 Fenster pro Runde
    expect(result.summary.slots).toBe(3);
    const starts = [...new Set(result.matches.map((m) => m.start))];
    expect(starts).toEqual(['2026-11-21T10:30', '2026-11-21T10:43', '2026-11-21T10:56']);
    for (const m of result.matches) expect(diffMinutes(m.start, m.end)).toBe(10);
    expect(result.summary.end).toBe('2026-11-21T11:06');
  });

  it('verteilt mehr Spiele als Felder auf mehrere Zeitfenster', () => {
    const inp = input([2, 2, 2, 2, 2, 2], {}, 2); // 12 Teams, 2 Felder ⇒ 6 Spiele/Runde ⇒ 3 Fenster
    const result = generateSchedule(inp);
    assertValid(result, inp);
    expect(result.summary.slots).toBe(15);
    expect(result.summary.derbies).toBe(0);
  });

  it('nutzt freie Felder für Spiele der nächsten Runde (kompakter Plan)', () => {
    const inp = input([1, 1, 1, 1, 1, 1, 1, 1, 1, 1], { rounds: 4 }); // 5 Spiele/Runde, 3 Felder
    const result = generateSchedule(inp);
    assertValid(result, inp);
    // 20 Spiele / 3 Felder ⇒ mindestens 7 Fenster; ohne Verdichtung wären es 8
    expect(result.summary.slots).toBeLessThan(8);
  });

  it('wechselt Felder, damit Teams verschiedene Feldarten erleben', () => {
    const inp = input([1, 1, 1, 1, 1, 1], { rounds: 3 });
    const result = generateSchedule(inp);
    for (const t of inp.teams) {
      const fields = result.matches.filter((m) => m.homeTeamId === t.id || m.awayTeamId === t.id).map((m) => m.fieldId);
      expect(new Set(fields).size).toBeGreaterThanOrEqual(2);
    }
  });

  it('kommt mit Sonderfällen zurecht (0/1 Teams, keine Felder, 2 Teams)', () => {
    expect(generateSchedule(input([])).matches).toEqual([]);
    expect(generateSchedule(input([1])).matches).toEqual([]);
    expect(generateSchedule(input([1, 1], {}, 0)).matches).toEqual([]);
    const two = generateSchedule(input([1, 1]));
    expect(two.matches).toHaveLength(5);
    expect(two.summary.repeats).toBe(4);
  });

  it('bleibt bei großen Turnieren performant (32 Teams)', () => {
    const inp = input([4, 4, 4, 4, 3, 3, 2, 2, 2, 2, 1, 1], { rounds: 8 }, 6);
    const t0 = performance.now();
    const result = generateSchedule(inp);
    expect(performance.now() - t0).toBeLessThan(3000);
    assertValid(result, inp);
    expect(result.summary.derbies).toBe(0);
  });
});

describe('computePairings / evaluatePairings', () => {
  it('bewertet Derbys teurer als Wiederholungen', () => {
    const clubOf = ['a', 'a', 'b', 'c'];
    const derby = evaluatePairings([{ pairs: [[0, 1], [2, 3]], bye: null }], clubOf);
    const repeat = evaluatePairings(
      [
        { pairs: [[0, 2], [1, 3]], bye: null },
        { pairs: [[0, 3], [1, 2]], bye: null },
        { pairs: [[0, 2], [1, 3]], bye: null },
      ],
      clubOf,
    );
    expect(derby).toBeGreaterThan(0);
    expect(repeat).toBeGreaterThan(0);
    expect(derby).toBeGreaterThan(repeat / 2);
  });

  it('findet bei 4 Teams aus 2 Vereinen à 2 die beiden derbyfreien Runden zuerst', () => {
    const rounds = computePairings({ clubOf: ['a', 'a', 'b', 'b'], rounds: 2, seed: 7 });
    for (const r of rounds) for (const [x, y] of r.pairs) expect(['a', 'a', 'b', 'b'][x]).not.toBe(['a', 'a', 'b', 'b'][y]);
  });
});

describe('analyzeFeasibility', () => {
  it('meldet zu wenige Teams und fehlende Felder als Fehler', () => {
    const codes = analyzeFeasibility(teamsFor([1]), 5, 0).map((i) => i.code);
    expect(codes).toEqual(['tooFewTeams', 'noFields']);
  });

  it('warnt, wenn Wiederholungen unvermeidbar sind', () => {
    const issues = analyzeFeasibility(teamsFor([1, 1, 1, 1]), 5, 3);
    expect(issues).toContainEqual({
      severity: 'warning',
      code: 'repeatsUnavoidable',
      params: { rounds: 5, maxRounds: 3 },
    });
  });

  it('warnt vor Derbys in jeder Runde, wenn ein Verein die Mehrheit stellt', () => {
    const issues = analyzeFeasibility(teamsFor([4, 1, 1]), 5, 3);
    expect(issues).toContainEqual({ severity: 'warning', code: 'derbiesEveryRound', params: { clubId: 'c0', perRound: 1 } });
  });

  it('meldet ungerade Teamzahl und ungleiche Spielfrei-Verteilung als Hinweis', () => {
    const codes = analyzeFeasibility(teamsFor([1, 1, 1, 1, 1, 1, 1]), 5, 3).map((i) => i.code);
    expect(codes).toContain('oddTeams');
    expect(codes).toContain('unequalByes');
  });

  it('meldet keine Probleme bei unkritischer Konstellation', () => {
    expect(analyzeFeasibility(teamsFor([2, 2, 2, 2]), 5, 3)).toEqual([]);
  });
});
