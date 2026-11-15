/**
 * Vollständiger Test des Konfigurationsraums eines Kinderfestivals:
 * 1–4 Vereine mit je 1–5 Teams und 1–6 Spielrunden.
 *
 * Für jede Konstellation werden die Invarianten des Spielplans, die
 * Genauigkeit der Vorab-Analyse (Warnung ⇔ Konflikt im Plan) und die
 * Vereins-Balance der Teams kleiner Vereine geprüft.
 */
import { describe, expect, it } from 'vitest';
import { analyzeFeasibility } from './feasibility';
import { clubImbalance } from './pairing';
import { generateSchedule, type ScheduleResult, type SchedulerInput } from './schedule';
import { assertValid, input } from './testHelpers';

const MAX_CLUBS = 4;
const MAX_TEAMS_PER_CLUB = 5;
const MAX_ROUNDS = 6;
const SEEDS = [1, 7];

/** Alle Vereinsgrößen-Kombinationen (absteigend sortiert, ohne Permutationen). */
function clubSizeCombinations(): number[][] {
  const out: number[][] = [];
  const build = (prefix: number[], max: number) => {
    if (prefix.length > 0) out.push(prefix);
    if (prefix.length === MAX_CLUBS) return;
    for (let size = max; size >= 1; size--) build([...prefix, size], size);
  };
  build([], MAX_TEAMS_PER_CLUB);
  return out.filter((sizes) => sizes.reduce((a, b) => a + b, 0) >= 2);
}

/** Spiele eines Teams je Verein (Index = Vereinsindex aus `input`). */
function gamesVsClub(result: ScheduleResult, teamId: string, clubCount: number): number[] {
  const counts = new Array<number>(clubCount).fill(0);
  for (const m of result.matches) {
    const opponent = m.homeTeamId === teamId ? m.awayTeamId : m.awayTeamId === teamId ? m.homeTeamId : null;
    if (opponent) counts[Number(/^c(\d+)t/.exec(opponent)![1])]! += 1;
  }
  return counts;
}

/**
 * Bestmögliche Verteilung von `games` Spielen auf Vereine, wenn gegen jeden
 * Verein höchstens so viele Spiele möglich sind, wie er Teams stellt
 * (sonst Wiederholung): gleichmäßig auffüllen, Vereine am Limit überspringen.
 */
function balancedTarget(games: number, caps: number[]): number[] {
  const target = caps.map(() => 0);
  for (let g = 0; g < games; g++) {
    let best = -1;
    target.forEach((v, k) => {
      if (v < caps[k]! && (best < 0 || v < target[best]!)) best = k;
    });
    target[best < 0 ? 0 : best]! += 1;
  }
  return target;
}

const cache = new Map<string, { inp: SchedulerInput; result: ScheduleResult; ms: number }>();

/** Berechnet einen Plan (je Konstellation nur einmal, die Tests teilen sich das Ergebnis). */
function run(sizes: number[], rounds: number, seed: number, fields = 2) {
  const key = `${sizes.join(',')}|${rounds}|${seed}|${fields}`;
  let entry = cache.get(key);
  if (!entry) {
    const inp = input(sizes, { rounds, seed }, fields);
    const t0 = performance.now();
    const result = generateSchedule(inp);
    entry = { inp, result, ms: performance.now() - t0 };
    cache.set(key, entry);
  }
  return entry;
}

const combinations = clubSizeCombinations();

describe('Konfigurationsraum: 1–4 Vereine × 1–5 Teams × 1–6 Runden', () => {
  it('deckt alle Vereinskombinationen ab', () => {
    // 5 + 15 + 35 + 70 Multimengen, abzüglich des Einzelteams [1]
    expect(combinations).toHaveLength(124);
  });

  describe.each(combinations.map((sizes) => [sizes.join('/'), sizes] as const))('Vereine %s', (_label, sizes) => {
    const n = sizes.reduce((a, b) => a + b, 0);

    it('liefert gültige, faire und deterministische Pläne', () => {
      for (let rounds = 1; rounds <= MAX_ROUNDS; rounds++) {
        for (const seed of SEEDS) {
          const { inp, result, ms } = run(sizes, rounds, seed);
          expect(ms).toBeLessThan(1000);
          assertValid(result, inp);

          // Jedes Team spielt oder hat spielfrei – in jeder Runde genau eins davon.
          expect(result.byes).toHaveLength(n % 2 === 1 ? rounds : 0);
          for (const s of result.stats) expect(s.games + s.byes).toBe(rounds);
          const byes = result.stats.map((s) => s.byes);
          expect(Math.max(...byes) - Math.min(...byes)).toBeLessThanOrEqual(1);
          expect(result.summary.maxGames - result.summary.minGames).toBeLessThanOrEqual(1);
          expect(result.matches).toHaveLength((rounds * (n - (n % 2))) / 2);

          // Reine Funktion: gleiche Eingabe ⇒ gleicher Plan (Stichprobe, spart Laufzeit).
          if (seed === SEEDS[0] && rounds === MAX_ROUNDS) expect(generateSchedule(inp)).toEqual(result);
        }
      }
    });

    it('warnt genau dann, wenn Derbys oder Wiederholungen unvermeidbar sind', () => {
      for (let rounds = 1; rounds <= MAX_ROUNDS; rounds++) {
        for (const seed of SEEDS) {
          const { inp, result } = run(sizes, rounds, seed);
          const warnings = analyzeFeasibility(inp.teams, rounds, inp.fieldIds.length).filter(
            (i) => i.severity === 'warning',
          );
          const conflicts = result.summary.derbies + result.summary.repeats;
          const context = `${sizes.join('/')} · ${rounds} Runden · Seed ${seed}`;
          if (warnings.length === 0) expect(conflicts, context).toBe(0);
          else expect(conflicts, `${context}: ${warnings.map((w) => w.code).join(', ')}`).toBeGreaterThan(0);

          for (const w of warnings) {
            if (w.code === 'derbiesEveryRound') {
              expect(result.summary.derbies, context).toBeGreaterThanOrEqual(rounds * w.params.perRound);
            }
          }
        }
      }
    });
  });

  it('belegt bei jeder Feldanzahl keine Felder doppelt', () => {
    for (const sizes of [[5, 5, 5, 5], [5, 1], [4, 4, 1], [3, 2, 2, 1]]) {
      for (let fields = 1; fields <= 6; fields++) {
        const { inp, result } = run(sizes, MAX_ROUNDS, 1, fields);
        assertValid(result, inp);
        const perRound = Math.floor(sizes.reduce((a, b) => a + b, 0) / 2);
        expect(result.summary.slots).toBeGreaterThanOrEqual(Math.ceil((MAX_ROUNDS * perRound) / fields));
      }
    }
  });
});

/**
 * Konstellationen, in denen die Balance von Einzelteams frei wählbar ist.
 * Ausgenommen ist, was andere Ziele erzwingen: Ein Verein stellt die Hälfte
 * der spielenden Teams (alle anderen müssen derbyfrei gegen ihn spielen).
 */
const balanceCombinations = combinations.filter((sizes) => {
  const n = sizes.reduce((a, b) => a + b, 0);
  const playing = n - (n % 2);
  return sizes.length >= 3 && sizes.includes(1) && !sizes.some((s) => 2 * s >= playing);
});

describe('Vereins-Balance im Konfigurationsraum', () => {
  // Pro Runde zusätzlich ausgenommen: Derbys/Wiederholungen unvermeidbar
  // (Warnung) oder ein Verein hat genau so viele fremde Gegner wie Runden –
  // dann muss jedes seiner Teams jeden Gegner treffen, auch das Einzelteam.
  it.each(balanceCombinations.map((sizes) => [sizes.join('/'), sizes] as const))(
    'Vereine %s: Einzelteams spielen gleichmäßig gegen die anderen Vereine',
    (_label, sizes) => {
      const n = sizes.reduce((a, b) => a + b, 0);
      const singleClubs = sizes.flatMap((s, k) => (s === 1 ? [k] : []));
      for (let rounds = 1; rounds <= MAX_ROUNDS; rounds++) {
        const tight = n % 2 === 0 && sizes.some((s) => s > 1 && n - s === rounds);
        if (tight) continue;
        for (const seed of SEEDS) {
          const { inp, result } = run(sizes, rounds, seed);
          if (analyzeFeasibility(inp.teams, rounds, 2).some((i) => i.severity === 'warning')) continue;
          for (const club of singleClubs) {
            const counts = gamesVsClub(result, `c${club}t0`, sizes.length).filter((_, k) => k !== club);
            const target = balancedTarget(
              counts.reduce((a, b) => a + b, 0),
              sizes.filter((_, k) => k !== club),
            );
            const context = `${rounds} Runden · Seed ${seed}: ${counts.join('/')} statt ${target.join('/')}`;
            // Bei drei Vereinen exakt ausgeglichen (±1).
            if (sizes.length === 3) expect(Math.max(...counts) - Math.min(...counts), context).toBeLessThanOrEqual(1);
            // Allgemein: höchstens 1 Spiel Abweichung von der bestmöglichen Verteilung.
            counts.forEach((c, k) => expect(Math.abs(c - target[k]!), context).toBeLessThanOrEqual(1));
          }
        }
      }
    },
  );
});

describe('Vereins-Balance bei sehr unterschiedlichen Teamzahlen', () => {
  it('lässt ein Einzelteam gleich oft gegen zwei große Vereine spielen (4 + 4 + 1)', () => {
    for (let rounds = 2; rounds <= MAX_ROUNDS; rounds++) {
      const { result } = run([4, 4, 1], rounds, 1);
      const [vsA, vsB] = gamesVsClub(result, 'c2t0', 3);
      expect(Math.abs(vsA! - vsB!), `${rounds} Runden: ${vsA}/${vsB}`).toBeLessThanOrEqual(1);
      expect(result.summary.derbies).toBe(0);
    }
  });

  it('gilt auch für zwei Einzelteams neben großen Vereinen (5 + 5 + 1 + 1)', () => {
    const { result } = run([5, 5, 1, 1], 4, 1);
    for (const team of ['c2t0', 'c3t0']) {
      const [vsA, vsB] = gamesVsClub(result, team, 4);
      expect(Math.abs(vsA! - vsB!)).toBeLessThanOrEqual(1);
    }
  });

  it('misst die Unausgewogenheit gewichtet je Verein', () => {
    const clubOf = ['a', 'a', 'b', 'c'];
    // c spielt zweimal gegen a, nie gegen b
    const unbalanced = clubImbalance(
      [
        { pairs: [[0, 3], [1, 2]], bye: null },
        { pairs: [[1, 3], [0, 2]], bye: null },
      ],
      clubOf,
    );
    const balanced = clubImbalance(
      [
        { pairs: [[0, 3], [1, 2]], bye: null },
        { pairs: [[2, 3], [0, 1]], bye: null },
      ],
      clubOf,
    );
    expect(balanced).toBeLessThan(unbalanced);
    // Zwei Vereine: nichts zu verteilen
    expect(clubImbalance([{ pairs: [[0, 2], [1, 3]], bye: null }], ['a', 'a', 'b', 'b'])).toBe(0);
  });
});
