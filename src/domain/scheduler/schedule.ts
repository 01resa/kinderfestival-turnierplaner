/**
 * Spielplan-Erzeugung: Paarungen → Zeitfenster → Spielfelder → Uhrzeiten.
 *
 * Reine Funktion von Eingabe (Teams, Felder, Konfiguration) auf Spielplan.
 * Keine Seiteneffekte, kein Zugriff auf Uhr oder Zufall außerhalb des Seeds –
 * dadurch vollständig unit-testbar und später auch serverseitig nutzbar.
 */
import type { Bye, Match, Schedule, TeamStats, TournamentConfig } from '../model';
import { addMinutes } from '../time';
import { computePairings, type PairingOptions } from './pairing';
import { hashString } from './random';

export interface SchedulerTeam {
  id: string;
  clubId: string;
}

export interface SchedulerInput {
  teams: readonly SchedulerTeam[];
  fieldIds: readonly string[];
  config: TournamentConfig;
}

export type ScheduleResult = Omit<Schedule, 'generatedAt'>;

/** Fingerabdruck aller planrelevanten Eingaben. */
export function scheduleInputKey(input: SchedulerInput): string {
  const { rounds, gameDurationMin, breakMin, start, seed } = input.config;
  return hashString(
    JSON.stringify({
      t: input.teams.map((t) => [t.id, t.clubId]),
      f: input.fieldIds,
      c: [rounds, gameDurationMin, breakMin, start, seed],
    }),
  );
}

export function generateSchedule(input: SchedulerInput, options?: PairingOptions): ScheduleResult {
  const { teams, fieldIds, config } = input;
  const inputKey = scheduleInputKey(input);
  const n = teams.length;
  const fieldCount = fieldIds.length;

  if (n < 2 || fieldCount === 0) {
    return {
      inputKey,
      matches: [],
      byes: [],
      stats: teams.map((t) => ({ teamId: t.id, games: 0, byes: 0, derbies: 0, repeats: 0 })),
      summary: { derbies: 0, repeats: 0, minGames: 0, maxGames: 0, slots: 0, end: null },
    };
  }

  const rounds = computePairings(
    { clubOf: teams.map((t) => t.clubId), rounds: config.rounds, seed: config.seed },
    options,
  );

  // --- Zeitfenster belegen ------------------------------------------------
  // Jedes Spiel landet im frühesten Fenster, in dem beide Teams frei sind
  // und noch ein Feld verfügbar ist. Die Reihenfolge pro Team bleibt erhalten.
  const nextFree = new Array<number>(n).fill(0);
  const slotLoad: number[] = [];
  interface Placed { round: number; slot: number; a: number; b: number }
  const placed: Placed[] = [];
  rounds.forEach((round, r) => {
    for (const [a, b] of round.pairs) {
      let slot = Math.max(nextFree[a]!, nextFree[b]!);
      while ((slotLoad[slot] ?? 0) >= fieldCount) slot++;
      slotLoad[slot] = (slotLoad[slot] ?? 0) + 1;
      nextFree[a] = slot + 1;
      nextFree[b] = slot + 1;
      placed.push({ round: r + 1, slot, a, b });
    }
  });

  // --- Felder zuweisen ----------------------------------------------------
  // Pro Fenster erhält jedes Spiel das freie Feld, auf dem seine Teams bisher
  // am seltensten standen – so wechseln Teams zwischen den Feldarten.
  const usage: number[][] = Array.from({ length: n }, () => new Array<number>(fieldCount).fill(0));
  const bySlot = new Map<number, Placed[]>();
  for (const p of placed) bySlot.set(p.slot, [...(bySlot.get(p.slot) ?? []), p]);
  const slotCount = slotLoad.length;
  const step = config.gameDurationMin + config.breakMin;

  const meetCount = new Map<string, number>();
  const matches: Match[] = [];
  for (let s = 0; s < slotCount; s++) {
    const games = (bySlot.get(s) ?? []).slice().sort((x, y) => x.round - y.round || x.a - y.a);
    const free = new Set(Array.from({ length: fieldCount }, (_, i) => i));
    const start = addMinutes(config.start, s * step);
    const end = addMinutes(start, config.gameDurationMin);
    for (const g of games) {
      let bestField = -1;
      let bestUse = Infinity;
      for (const f of free) {
        const use = usage[g.a]![f]! + usage[g.b]![f]!;
        if (use < bestUse) {
          bestUse = use;
          bestField = f;
        }
      }
      free.delete(bestField);
      usage[g.a]![bestField]! += 1;
      usage[g.b]![bestField]! += 1;

      const home = teams[g.a]!;
      const away = teams[g.b]!;
      const key = [home.id, away.id].sort().join('|');
      const meeting = (meetCount.get(key) ?? 0) + 1;
      meetCount.set(key, meeting);
      matches.push({
        id: `m-${g.round}-${s}-${bestField}`,
        round: g.round,
        slot: s,
        fieldId: fieldIds[bestField]!,
        homeTeamId: home.id,
        awayTeamId: away.id,
        start,
        end,
        derby: home.clubId === away.clubId,
        meeting,
      });
    }
  }
  matches.sort((x, y) => x.slot - y.slot || fieldIds.indexOf(x.fieldId) - fieldIds.indexOf(y.fieldId));

  // --- Spielfrei & Statistik ----------------------------------------------
  const byes: Bye[] = rounds.flatMap((r, i) => (r.bye === null ? [] : [{ round: i + 1, teamId: teams[r.bye]!.id }]));
  const stats: TeamStats[] = teams.map((t) => {
    const own = matches.filter((m) => m.homeTeamId === t.id || m.awayTeamId === t.id);
    return {
      teamId: t.id,
      games: own.length,
      byes: byes.filter((b) => b.teamId === t.id).length,
      derbies: own.filter((m) => m.derby).length,
      repeats: own.filter((m) => m.meeting > 1).length,
    };
  });
  const games = stats.map((s) => s.games);

  return {
    inputKey,
    matches,
    byes,
    stats,
    summary: {
      derbies: matches.filter((m) => m.derby).length,
      repeats: matches.filter((m) => m.meeting > 1).length,
      minGames: Math.min(...games),
      maxGames: Math.max(...games),
      slots: slotCount,
      end: slotCount > 0 ? addMinutes(config.start, (slotCount - 1) * step + config.gameDurationMin) : null,
    },
  };
}
