/**
 * Layout-Rechnung der Spielfeld-Übersicht: Wie viele Pixel pro Minute sind
 * mindestens nötig, damit jeder Spielblock vollständig lesbar bleibt, welche
 * Zoomstufen gibt es und wie dicht steht die Zeitachse.
 */
export type Orientation = 'vertical' | 'horizontal';

/** Schriftgröße der Spielblöcke in px (0.75rem). */
export const BLOCK_FONT_PX = 12;
/** Zeilenhöhe in px – 1,5 × Schrift, damit Logos (1,5 em) in die Zeile passen. */
export const BLOCK_LINE_PX = 18;
/** Zeilen pro Spielblock: Uhrzeit, Team 1, „–“, Team 2. */
export const BLOCK_LINES = 4;
/** Innenabstand + Rahmen eines Blocks (oben + unten) in px. */
export const BLOCK_PADDING_PX = 12;
/** Mindestbreite eines Blocks im Querformat, damit Teamnamen lesbar sind. */
export const BLOCK_MIN_WIDTH_PX = 140;
/** Mindestbreite einer Feld-Bahn im Hochformat. */
export const LANE_MIN_WIDTH_PX = 120;

/** Höhe einer Feld-Bahn im Querformat: ein Block plus Rand. */
export const HORIZONTAL_LANE_PX = BLOCK_LINES * BLOCK_LINE_PX + BLOCK_PADDING_PX + 8;

/** Faktoren der Zoomstufen relativ zur kleinsten lesbaren Stufe. */
const ZOOM_FACTORS = [1, 1.25, 1.5, 2, 3] as const;

/** Kleinste Pixel-pro-Minute-Zahl, bei der ein Spielblock noch alle Texte zeigt. */
export function minPxPerMinute(opts: {
  orientation: Orientation;
  gameDurationMin: number;
  lineHeightPx?: number;
}): number {
  const duration = Math.max(1, opts.gameDurationMin);
  const needed =
    opts.orientation === 'vertical'
      ? BLOCK_LINES * (opts.lineHeightPx ?? BLOCK_LINE_PX) + BLOCK_PADDING_PX
      : BLOCK_MIN_WIDTH_PX;
  return Math.max(1, Math.ceil(needed / duration));
}

/** Aufsteigende, eindeutige Zoomstufen in px/Minute; die erste ist `min`. */
export function zoomLevels(min: number): number[] {
  return [...new Set(ZOOM_FACTORS.map((f) => Math.max(min, Math.round(min * f))))].sort((a, b) => a - b);
}

/** Gespeicherte Zoomstufe (Index) auf die vorhandenen Stufen begrenzen. */
export function clampZoom(index: number, levels: readonly number[]): number {
  if (!Number.isFinite(index)) return 0;
  return Math.min(Math.max(Math.trunc(index), 0), levels.length - 1);
}

const TICK_STEPS = [5, 10, 15, 30, 60] as const;
/** Mindestabstand der Achsenbeschriftungen in px. */
export const TICK_MIN_SPACING: Record<Orientation, number> = { vertical: 28, horizontal: 64 };

/** Abstand der Achsenbeschriftungen in Minuten, sodass sie sich nicht überlappen. */
export function tickStep(ppm: number, orientation: Orientation): number {
  return TICK_STEPS.find((step) => step * ppm >= TICK_MIN_SPACING[orientation]) ?? 60;
}
