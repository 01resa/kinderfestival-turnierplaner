/**
 * Paarungsberechnung: legt fest, wer in welcher Runde gegen wen spielt.
 *
 * Modell: In jeder Runde spielt jedes Team genau einmal; bei ungerader
 * Teamzahl hat ein Team spielfrei. Gesucht ist eine Folge von Runden mit
 * minimalen Kosten:
 *
 *   - Derby (gleicher Verein)          → DERBY_COST pro Spiel
 *   - n-te Wiederholung einer Paarung  → REPEAT_COST · (n − 1)
 *   - gleicher Gegner in Folgerunden   → BACK_TO_BACK_COST
 *   - ungleich verteilte Spielfrei-Runden → BYE_UNFAIR_COST
 *
 * Derbys wiegen schwerer als Wiederholungen: Beim Kinderfestival geht es
 * darum, Kinder anderer Vereine kennenzulernen.
 *
 * Zwei Strategien konkurrieren, der günstigste Plan gewinnt:
 *   A) Kreisverfahren (Round-Robin) mit optimierter Startaufstellung –
 *      garantiert keine Wiederholungen, solange Runden ≤ Teams − 1.
 *   B) Rundenweise gierige Paarung mit lokaler Verbesserung (Paartausch) –
 *      flexibler bei vielen Vereins-Teams.
 */
import { createRng, shuffle, type Rng } from './random';

export const DERBY_COST = 100;
export const REPEAT_COST = 40;
export const BACK_TO_BACK_COST = 15;
export const BYE_UNFAIR_COST = 10_000;

export interface PairingRound {
  pairs: Array<[number, number]>;
  bye: number | null;
}

export interface PairingProblem {
  /** Vereinskennung je Team-Index. */
  clubOf: readonly string[];
  rounds: number;
  seed: number;
}

/** Gesamtkosten eines Rundenplans. */
export function evaluatePairings(rounds: readonly PairingRound[], clubOf: readonly string[]): number {
  const n = clubOf.length;
  const meet = new Map<number, number>();
  const byes = new Array<number>(n).fill(0);
  const lastOpp = new Array<number>(n).fill(-1);
  let cost = 0;
  for (const round of rounds) {
    const opp = new Array<number>(n).fill(-1);
    for (const [a, b] of round.pairs) {
      if (clubOf[a] === clubOf[b]) cost += DERBY_COST;
      const key = a < b ? a * n + b : b * n + a;
      const m = (meet.get(key) ?? 0) + 1;
      meet.set(key, m);
      if (m > 1) cost += REPEAT_COST * (m - 1);
      if (lastOpp[a] === b) cost += BACK_TO_BACK_COST;
      opp[a] = b;
      opp[b] = a;
    }
    if (round.bye !== null) byes[round.bye]! += 1;
    for (let i = 0; i < n; i++) lastOpp[i] = opp[i]!;
  }
  if (n > 0) {
    const spread = Math.max(...byes) - Math.min(...byes);
    if (spread > 1) cost += BYE_UNFAIR_COST * (spread - 1);
  }
  return cost;
}

// ---------------------------------------------------------------------------
// Strategie A: Kreisverfahren
// ---------------------------------------------------------------------------

const DUMMY = -1;

/** Alle n−1 (bzw. n) Basisrunden des Kreisverfahrens für eine Aufstellung. */
function circleBaseRounds(order: readonly number[]): PairingRound[] {
  const slots = order.length % 2 === 0 ? order.slice() : [...order, DUMMY];
  const m = slots.length;
  const fixed = slots[0]!;
  const ring = slots.slice(1);
  const rounds: PairingRound[] = [];
  for (let k = 0; k < m - 1; k++) {
    const arr = [fixed, ...ring.slice(k), ...ring.slice(0, k)];
    const pairs: Array<[number, number]> = [];
    let bye: number | null = null;
    for (let i = 0; i < m / 2; i++) {
      const a = arr[i]!;
      const b = arr[m - 1 - i]!;
      if (a === DUMMY) bye = b;
      else if (b === DUMMY) bye = a;
      else pairs.push([a, b]);
    }
    rounds.push({ pairs, bye });
  }
  return rounds;
}

/**
 * Wählt aus den Basisrunden die benötigte Anzahl aus: zunächst komplette
 * Durchgänge, für den Rest die Runden mit den wenigsten Derbys.
 */
function selectCircleRounds(base: PairingRound[], wanted: number, clubOf: readonly string[]): PairingRound[] {
  const derbies = (r: PairingRound) => r.pairs.filter(([a, b]) => clubOf[a] === clubOf[b]).length;
  const full = Math.floor(wanted / base.length);
  const rest = wanted % base.length;
  const out: PairingRound[] = [];
  for (let c = 0; c < full; c++) out.push(...base);
  if (rest > 0) {
    const best = base
      .map((r, i) => ({ i, d: derbies(r) }))
      .sort((x, y) => x.d - y.d || x.i - y.i)
      .slice(0, rest)
      .sort((x, y) => x.i - y.i)
      .map((x) => base[x.i]!);
    out.push(...best);
  }
  return out;
}

function circleSchedule(order: readonly number[], problem: PairingProblem): PairingRound[] {
  return selectCircleRounds(circleBaseRounds(order), problem.rounds, problem.clubOf);
}

function strategyCircle(problem: PairingProblem, rng: Rng, restarts: number): PairingRound[] {
  const n = problem.clubOf.length;
  let best: PairingRound[] = [];
  let bestCost = Infinity;
  for (let r = 0; r < restarts; r++) {
    let order = shuffle(Array.from({ length: n }, (_, i) => i), rng);
    let current = circleSchedule(order, problem);
    let cost = evaluatePairings(current, problem.clubOf);
    // Hill climbing über Positionstausch zweier Teams.
    let improved = true;
    while (improved && cost > 0) {
      improved = false;
      for (let i = 0; i < n - 1 && !improved; i++) {
        for (let j = i + 1; j < n && !improved; j++) {
          const candidate = order.slice();
          [candidate[i], candidate[j]] = [candidate[j]!, candidate[i]!];
          const sched = circleSchedule(candidate, problem);
          const c = evaluatePairings(sched, problem.clubOf);
          if (c < cost) {
            order = candidate;
            current = sched;
            cost = c;
            improved = true;
          }
        }
      }
    }
    if (cost < bestCost) {
      best = current;
      bestCost = cost;
      if (cost === 0) break;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Strategie B: gierig + lokale Verbesserung
// ---------------------------------------------------------------------------

function strategyGreedy(problem: PairingProblem, rng: Rng): PairingRound[] {
  const { clubOf } = problem;
  const n = clubOf.length;
  const meet: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const byes = new Array<number>(n).fill(0);
  let lastOpp = new Array<number>(n).fill(-1);

  const pairCost = (a: number, b: number) => {
    const m = meet[a]![b]!;
    return (
      (clubOf[a] === clubOf[b] ? DERBY_COST : 0) +
      REPEAT_COST * m +
      (lastOpp[a] === b ? BACK_TO_BACK_COST : 0)
    );
  };

  const rounds: PairingRound[] = [];
  for (let r = 0; r < problem.rounds; r++) {
    let players = shuffle(Array.from({ length: n }, (_, i) => i), rng);
    let bye: number | null = null;
    if (n % 2 === 1) {
      const minByes = Math.min(...byes);
      const candidates = players.filter((p) => byes[p] === minByes);
      bye = candidates[Math.floor(rng() * candidates.length)]!;
      players = players.filter((p) => p !== bye);
    }

    // Gierig: jeweils den günstigsten freien Partner wählen.
    const pairs: Array<[number, number]> = [];
    const open = players.slice();
    while (open.length >= 2) {
      const a = open.shift()!;
      let bestIdx = 0;
      let bestCost = Infinity;
      open.forEach((b, idx) => {
        const c = pairCost(a, b);
        if (c < bestCost) {
          bestCost = c;
          bestIdx = idx;
        }
      });
      pairs.push([a, open.splice(bestIdx, 1)[0]!]);
    }

    // Lokale Verbesserung: zwei Paare tauschen Partner, solange es billiger wird.
    let improved = true;
    while (improved) {
      improved = false;
      for (let i = 0; i < pairs.length - 1; i++) {
        for (let j = i + 1; j < pairs.length; j++) {
          const [a, b] = pairs[i]!;
          const [c, d] = pairs[j]!;
          const now = pairCost(a, b) + pairCost(c, d);
          const alt1 = pairCost(a, c) + pairCost(b, d);
          const alt2 = pairCost(a, d) + pairCost(b, c);
          if (alt1 < now && alt1 <= alt2) {
            pairs[i] = [a, c];
            pairs[j] = [b, d];
            improved = true;
          } else if (alt2 < now) {
            pairs[i] = [a, d];
            pairs[j] = [b, c];
            improved = true;
          }
        }
      }
    }

    const opp = new Array<number>(n).fill(-1);
    for (const [a, b] of pairs) {
      meet[a]![b]! += 1;
      meet[b]![a]! += 1;
      opp[a] = b;
      opp[b] = a;
    }
    if (bye !== null) byes[bye]! += 1;
    lastOpp = opp;
    rounds.push({ pairs, bye });
  }
  return rounds;
}

// ---------------------------------------------------------------------------

export interface PairingOptions {
  circleRestarts?: number;
  greedyAttempts?: number;
}

/** Berechnet die Paarungen aller Runden. Reine Funktion: gleiche Eingabe ⇒ gleiche Ausgabe. */
export function computePairings(problem: PairingProblem, options: PairingOptions = {}): PairingRound[] {
  const n = problem.clubOf.length;
  if (n < 2 || problem.rounds < 1) {
    return Array.from({ length: Math.max(0, problem.rounds) }, () => ({ pairs: [], bye: n === 1 ? 0 : null }));
  }
  const rng = createRng(problem.seed);
  const circleRestarts = options.circleRestarts ?? (n <= 24 ? 8 : 3);
  const greedyAttempts = options.greedyAttempts ?? (n <= 24 ? 60 : 20);

  let best = strategyCircle(problem, rng, circleRestarts);
  let bestCost = evaluatePairings(best, problem.clubOf);
  for (let i = 0; i < greedyAttempts && bestCost > 0; i++) {
    const candidate = strategyGreedy(problem, rng);
    const cost = evaluatePairings(candidate, problem.clubOf);
    if (cost < bestCost) {
      best = candidate;
      bestCost = cost;
    }
  }
  // Paare kanonisch sortieren: stabilere Darstellung, unabhängig vom Zufall.
  return best.map((r) => ({
    bye: r.bye,
    pairs: r.pairs.map(([a, b]) => (a < b ? [a, b] : [b, a]) as [number, number]).sort((x, y) => x[0] - y[0]),
  }));
}
