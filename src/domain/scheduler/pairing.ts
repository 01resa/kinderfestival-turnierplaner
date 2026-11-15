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
 *   - unausgewogene Gegner-Vereine     → nachrangig (siehe unten)
 *
 * Vereins-Balance: Ein Team soll möglichst gleich oft gegen jeden fremden
 * Verein spielen – auch wenn die Vereine sehr unterschiedlich viele Teams
 * stellen (z. B. 4 + 4 + 1). Gemessen wird pro Team die Summe der Quadrate
 * der Spiele je fremdem Verein, abzüglich des bei Gleichverteilung minimal
 * möglichen Werts (siehe `clubImbalance`). Jeder Verein zählt dabei gleich
 * (Teamwert ÷ Teamzahl des Vereins): Sonst würden die zwangsläufig
 * unausgewogenen Teams großer Vereine die Einzelteams kleiner Vereine
 * überstimmen. Die Balance ist lexikografisch
 * nachrangig: Sie entscheidet nur zwischen Plänen mit gleichen Kosten für
 * Derbys, Wiederholungen und Folgebegegnungen und erkauft nie ein
 * zusätzliches Derby oder eine Wiederholung.
 *
 * Derbys wiegen schwerer als Wiederholungen: Beim Kinderfestival geht es
 * darum, Kinder anderer Vereine kennenzulernen.
 *
 * Zwei Strategien konkurrieren, der günstigste Plan gewinnt:
 *   A) Kreisverfahren (Round-Robin) mit optimierter Startaufstellung –
 *      garantiert keine Wiederholungen, solange Runden ≤ Teams − 1.
 *   B) Rundenweise gierige Paarung mit lokaler Verbesserung (Paartausch) –
 *      flexibler bei vielen Vereins-Teams.
 * Der jeweils beste Plan wird anschließend global nachoptimiert
 * (Partner- und Spielfrei-Tausch innerhalb einer Runde, bewertet über den
 * gesamten Plan), weil die rundenweise Sicht die Vereins-Balance nicht sieht.
 */
import { createRng, shuffle, type Rng } from './random';

export const DERBY_COST = 100;
export const REPEAT_COST = 40;
export const BACK_TO_BACK_COST = 15;
export const BYE_UNFAIR_COST = 10_000;
/**
 * Faktor, mit dem die vorrangigen Kosten skaliert werden, damit die
 * Vereins-Balance (max. Rundenzahl² je Team, also deutlich kleiner) nur
 * als Tiebreaker wirkt.
 */
export const PRIMARY_SCALE = 10_000;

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

/**
 * Gesamtkosten eines Rundenplans. Mit `withBalance = false` nur die
 * vorrangigen Kosten (Derby, Wiederholung, Folgebegegnung, Spielfrei).
 */
export function evaluatePairings(
  rounds: readonly PairingRound[],
  clubOf: readonly string[],
  withBalance = true,
): number {
  const { clubIdx } = clubInfo(clubOf);
  const n = clubOf.length;
  const meet = new Uint16Array(n * n);
  const byes = new Uint16Array(n);
  let lastOpp = new Int16Array(n).fill(-1);
  let opp = new Int16Array(n);
  let cost = 0;
  for (const round of rounds) {
    opp.fill(-1);
    for (const [a, b] of round.pairs) {
      if (clubIdx[a] === clubIdx[b]) cost += DERBY_COST;
      const key = a < b ? a * n + b : b * n + a;
      const m = ++meet[key]!;
      if (m > 1) cost += REPEAT_COST * (m - 1);
      if (lastOpp[a] === b) cost += BACK_TO_BACK_COST;
      opp[a] = b;
      opp[b] = a;
    }
    if (round.bye !== null) byes[round.bye]! += 1;
    [lastOpp, opp] = [opp, lastOpp];
  }
  if (n > 0) {
    const spread = Math.max(...byes) - Math.min(...byes);
    if (spread > 1) cost += BYE_UNFAIR_COST * (spread - 1);
  }
  return cost * PRIMARY_SCALE + (withBalance ? clubImbalance(rounds, clubOf) : 0);
}

interface ClubInfo {
  /** Vereinsindex je Team. */
  clubIdx: Uint8Array;
  /** Teamzahl je Verein. */
  size: number[];
}

const clubInfoCache = new WeakMap<readonly string[], ClubInfo>();

/** Vereinsindizes und -größen; je `clubOf`-Array nur einmal berechnet. */
function clubInfo(clubOf: readonly string[]): ClubInfo {
  let info = clubInfoCache.get(clubOf);
  if (!info) {
    const clubs = [...new Set(clubOf)];
    const clubIdx = Uint8Array.from(clubOf, (c) => clubs.indexOf(c));
    const size = clubs.map((_, k) => clubIdx.filter((x) => x === k).length);
    info = { clubIdx, size };
    clubInfoCache.set(clubOf, info);
  }
  return info;
}

/**
 * Je Team: Σ (Spiele gegen Verein k)² über die fremden Vereine, abzüglich
 * des Minimums bei gleichmäßiger Verteilung derselben Spielzahl; geteilt
 * durch die Teamzahl des eigenen Vereins und über alle Teams summiert.
 * 0 ⇔ jedes Team spielt gleich oft (±1) gegen jeden fremden Verein.
 */
export function clubImbalance(rounds: readonly PairingRound[], clubOf: readonly string[]): number {
  const { clubIdx, size } = clubInfo(clubOf);
  const clubCount = size.length;
  if (clubCount < 3) return 0; // höchstens ein fremder Verein ⇒ nichts zu verteilen
  const n = clubOf.length;
  const counts = new Uint16Array(n * clubCount);
  for (const round of rounds) {
    for (const [a, b] of round.pairs) {
      if (clubIdx[a] === clubIdx[b]) continue;
      counts[a * clubCount + clubIdx[b]!]! += 1;
      counts[b * clubCount + clubIdx[a]!]! += 1;
    }
  }
  const foreign = clubCount - 1;
  let excess = 0;
  for (let i = 0; i < n; i++) {
    let games = 0;
    let squares = 0;
    for (let k = 0; k < clubCount; k++) {
      const c = counts[i * clubCount + k]!;
      games += c;
      squares += c * c;
    }
    const q = Math.floor(games / foreign);
    const r = games % foreign;
    excess += (squares - (r * (q + 1) ** 2 + (foreign - r) * q * q)) / size[clubIdx[i]!]!;
  }
  return excess;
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

/**
 * Optimiert nur die vorrangigen Kosten: Mit Vereins-Balance findet das
 * Hill-Climbing sehr viele winzige Verbesserungen und wird ein Vielfaches
 * langsamer, ohne messbar bessere Pläne zu liefern. Die Balance übernehmen
 * die gierige Strategie und die Nachoptimierung.
 */
function strategyCircle(problem: PairingProblem, rng: Rng, restarts: number): PairingRound[] {
  const n = problem.clubOf.length;
  let best: PairingRound[] = [];
  let bestCost = Infinity;
  for (let r = 0; r < restarts; r++) {
    let order = shuffle(Array.from({ length: n }, (_, i) => i), rng);
    let current = circleSchedule(order, problem);
    let cost = evaluatePairings(current, problem.clubOf, false);
    // Hill climbing über Positionstausch zweier Teams.
    let improved = true;
    while (improved && cost > 0) {
      improved = false;
      for (let i = 0; i < n - 1 && !improved; i++) {
        for (let j = i + 1; j < n && !improved; j++) {
          const candidate = order.slice();
          [candidate[i], candidate[j]] = [candidate[j]!, candidate[i]!];
          const sched = circleSchedule(candidate, problem);
          const c = evaluatePairings(sched, problem.clubOf, false);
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

function strategyGreedy(problem: PairingProblem, rng: Rng, withBalance: boolean): PairingRound[] {
  const { clubOf } = problem;
  const n = clubOf.length;
  const meet: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const byes = new Array<number>(n).fill(0);
  let lastOpp = new Array<number>(n).fill(-1);

  // Spiele je Team gegen jeden Verein – für die Vereins-Balance.
  const { clubIdx, size: clubSize } = clubInfo(clubOf);
  const vsClub: number[][] = Array.from({ length: n }, () => new Array<number>(clubSize.length).fill(0));
  const balance = withBalance && clubSize.length >= 3;
  const pairCost = (a: number, b: number) => {
    const m = meet[a]![b]!;
    const derby = clubOf[a] === clubOf[b];
    const primary = (derby ? DERBY_COST : 0) + REPEAT_COST * m + (lastOpp[a] === b ? BACK_TO_BACK_COST : 0);
    // Zuwachs der gewichteten Quadratsumme: ((c+1)² − c²) / Vereinsgröße = (2c + 1) / Vereinsgröße
    const imbalance =
      balance && !derby
        ? (2 * vsClub[a]![clubIdx[b]!]! + 1) / clubSize[clubIdx[a]!]! +
          (2 * vsClub[b]![clubIdx[a]!]! + 1) / clubSize[clubIdx[b]!]!
        : 0;
    return primary * PRIMARY_SCALE + imbalance;
  };

  const rounds: PairingRound[] = [];
  for (let r = 0; r < problem.rounds; r++) {
    let players = shuffle(Array.from({ length: n }, (_, i) => i), rng);
    let bye: number | null = null;
    if (n % 2 === 1) {
      const minByes = Math.min(...byes);
      const fair = players.filter((p) => byes[p] === minByes);
      // Spielfrei bevorzugt an ein Team des größten Vereins: Das senkt den
      // Derby-Druck, wenn ein Verein (fast) die Hälfte der Teams stellt.
      const largest = Math.max(...fair.map((p) => clubSize[clubIdx[p]!]!));
      const candidates = fair.filter((p) => clubSize[clubIdx[p]!]! === largest);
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
      vsClub[a]![clubIdx[b]!]! += 1;
      vsClub[b]![clubIdx[a]!]! += 1;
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
// Globale Nachoptimierung
// ---------------------------------------------------------------------------

/**
 * Lokale Suche über den gesamten Plan: In jeder Runde werden der Partnertausch
 * zweier Paare sowie der Tausch des spielfreien Teams mit einem spielenden
 * Team probiert und übernommen, sobald die Gesamtkosten sinken.
 */
function polish(rounds: readonly PairingRound[], clubOf: readonly string[], maxPasses = 20): PairingRound[] {
  let plan: PairingRound[] = rounds.map((r) => ({ bye: r.bye, pairs: r.pairs.map(([a, b]) => [a, b] as [number, number]) }));
  let cost = evaluatePairings(plan, clubOf);
  const accept = (r: number, round: PairingRound) => {
    const candidate = plan.slice();
    candidate[r] = round;
    const c = evaluatePairings(candidate, clubOf);
    if (c >= cost) return false;
    plan = candidate;
    cost = c;
    return true;
  };
  for (let pass = 0; pass < maxPasses && cost > 0; pass++) {
    let improved = false;
    for (let r = 0; r < plan.length; r++) {
      const count = plan[r]!.pairs.length;
      // Partnertausch zweier Paare
      for (let i = 0; i < count - 1; i++) {
        for (let j = i + 1; j < count; j++) {
          const [a, b] = plan[r]!.pairs[i]!;
          const [c, d] = plan[r]!.pairs[j]!;
          const options: Array<[[number, number], [number, number]]> = [
            [[a, c], [b, d]],
            [[a, d], [b, c]],
          ];
          for (const [p, q] of options) {
            const pairs = plan[r]!.pairs.slice();
            pairs[i] = p;
            pairs[j] = q;
            if (accept(r, { bye: plan[r]!.bye, pairs })) {
              improved = true;
              break;
            }
          }
        }
      }
      // Spielfrei-Tausch mit einem spielenden Team
      for (let i = 0; i < count && plan[r]!.bye !== null; i++) {
        const [a, b] = plan[r]!.pairs[i]!;
        const options: Array<[number, number]> = [
          [a, b],
          [b, a],
        ];
        for (const [stay, leave] of options) {
          const pairs = plan[r]!.pairs.slice();
          pairs[i] = [stay, plan[r]!.bye!];
          if (accept(r, { bye: leave, pairs })) {
            improved = true;
            break;
          }
        }
      }
    }
    if (!improved) break;
  }
  return plan;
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
  const circleRestarts = options.circleRestarts ?? (n <= 24 ? 8 : 3);
  const greedyAttempts = options.greedyAttempts ?? (n <= 24 ? 60 : 20);

  const search = (withBalance: boolean) => {
    const rng = createRng(problem.seed);
    let best = strategyCircle(problem, rng, circleRestarts);
    let bestCost = evaluatePairings(best, problem.clubOf, withBalance);
    for (let i = 0; i < greedyAttempts && bestCost > 0; i++) {
      const candidate = strategyGreedy(problem, rng, withBalance);
      const cost = evaluatePairings(candidate, problem.clubOf, withBalance);
      if (cost < bestCost) {
        best = candidate;
        bestCost = cost;
      }
    }
    return polish(best, problem.clubOf);
  };

  // Zwei Suchläufe: mit Vereins-Balance und ohne (reine Derby-/Wiederholungs-
  // Optimierung). Die Nachoptimierung verschlechtert die vorrangigen Kosten
  // nie, daher ist das Ergebnis dort mindestens so gut wie ohne Balance.
  let best = search(true);
  if (new Set(problem.clubOf).size >= 3) {
    const plain = search(false);
    if (evaluatePairings(plain, problem.clubOf) < evaluatePairings(best, problem.clubOf)) best = plain;
  }
  // Paare kanonisch sortieren: stabilere Darstellung, unabhängig vom Zufall.
  return best.map((r) => ({
    bye: r.bye,
    pairs: r.pairs.map(([a, b]) => (a < b ? [a, b] : [b, a]) as [number, number]).sort((x, y) => x[0] - y[0]),
  }));
}
