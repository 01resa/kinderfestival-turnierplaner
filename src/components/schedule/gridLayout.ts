/**
 * Layout-Rechnung der Spielfeld-Übersicht: Wie viele Pixel pro Minute sind
 * mindestens nötig, damit jeder Spielblock vollständig lesbar bleibt, welche
 * Zoomstufen gibt es und wie dicht steht die Zeitachse.
 */
export type Orientation = 'vertical' | 'horizontal';

/**
 * Schriftgröße der Spielblöcke in px bei 16 px Grundschrift. Die Blöcke setzen
 * `0.75rem`; bei anderer Grundschrift rechnet {@link blockMetrics} mit der
 * tatsächlichen Größe.
 */
export const BLOCK_FONT_PX = 12;
/** Zeilenhöhe in px bei {@link BLOCK_FONT_PX} – 1,5 × Schrift, damit Logos (1,5 em) in die Zeile passen. */
export const BLOCK_LINE_PX = 18;
/** Zeilen pro Spielblock: Uhrzeit, Team 1, „–“, Team 2. */
export const BLOCK_LINES = 4;
/** Innenabstand + Rahmen eines Blocks (oben + unten) in px. */
export const BLOCK_PADDING_PX = 12;
/** Rahmenstärke im Logo-Modus (oben Heim-, unten Gastfarbe). */
export const LOGO_BORDER = 4;
/**
 * Luft zwischen Rahmen und Inhalt im Logo-Modus. Rahmen + Luft (je Seite)
 * ergeben genau die Hälfte von {@link BLOCK_PADDING_PX}.
 */
export const LOGO_GAP = BLOCK_PADDING_PX / 2 - LOGO_BORDER;
/** Mindestbreite eines Blocks im Querformat, damit Teamnamen lesbar sind. */
export const BLOCK_MIN_WIDTH_PX = 140;
/** Mindestbreite einer Feld-Bahn im Hochformat. */
export const LANE_MIN_WIDTH_PX = 120;

/** Rand über und unter einem Block in der Querformat-Bahn (je Seite). */
const LANE_INSET_PX = 4;
/** Trennlinie einer Bahn (oben im Querformat, links im Hochformat). */
const LANE_BORDER_PX = 1;

/** Faktoren der Zoomstufen relativ zur kleinsten lesbaren Stufe. */
const ZOOM_FACTORS = [1, 1.25, 1.5, 2, 3] as const;

/** Waagerechter Innenabstand + Rahmen eines Blocks (links + rechts) in px. */
export const BLOCK_PADDING_X_PX = 24;
/** Breite von Logo bzw. Farbpunkt samt Abstand vor dem Teamnamen (bei {@link BLOCK_FONT_PX}). */
export const BLOCK_MARKER_PX = BLOCK_LINE_PX + 4;

/** Maße eines Spielblocks für eine bestimmte Schriftgröße. */
export interface BlockMetrics {
  fontPx: number;
  /** 1,5 × Schrift (aufgerundet): Ein Logo (1,5 em) passt genau in eine Zeile. */
  lineHeightPx: number;
  /** Mindesthöhe eines Blocks: vier Zeilen plus Innenabstand und Rahmen. */
  blockHeightPx: number;
  /** Breite von Logo bzw. Farbpunkt samt Abstand vor dem Teamnamen. */
  markerPx: number;
}

/**
 * Blockmaße aus der tatsächlichen Blockschrift. Logo (1,5 em) und Schrift wachsen
 * mit der Grundschrift des Browsers; Zeilen- und Blockhöhe müssen mitwachsen,
 * sonst ragen Logos in den Rahmen. Bei {@link BLOCK_FONT_PX} ergeben sich die
 * Standardwerte (18 / 84 / 22).
 */
export function blockMetrics(fontPx: number = BLOCK_FONT_PX): BlockMetrics {
  const font = Number.isFinite(fontPx) && fontPx > 0 ? fontPx : BLOCK_FONT_PX;
  const lineHeightPx = Math.ceil(1.5 * font);
  return {
    fontPx: font,
    lineHeightPx,
    blockHeightPx: BLOCK_LINES * lineHeightPx + BLOCK_PADDING_PX,
    markerPx: lineHeightPx + 4,
  };
}

/**
 * Höhe einer Feld-Bahn im Querformat: Block plus Rand oben/unten plus Trennlinie,
 * damit der Block seine volle Mindesthöhe bekommt.
 */
export function horizontalLanePx(blockHeightPx: number = blockMetrics().blockHeightPx): number {
  return blockHeightPx + 2 * LANE_INSET_PX + LANE_BORDER_PX;
}

/** Abstand eines Blocks zum Rand seiner Bahn (oben/unten im Querformat, links/rechts im Hochformat). */
export const BLOCK_INSET_PX = LANE_INSET_PX;

/** Grobe Breitenschätzung für Text, wenn kein Canvas zum Messen da ist (z. B. jsdom). */
export function estimateTextWidth(text: string, fontPx: number = BLOCK_FONT_PX): number {
  return Math.ceil(text.length * fontPx * 0.6);
}

/**
 * Breite, die ein Block braucht, damit der längste Teamname vollständig
 * lesbar ist – mindestens {@link BLOCK_MIN_WIDTH_PX}.
 */
export function blockMinWidth(
  names: readonly string[],
  opts: { withMarker: boolean; measure?: (text: string) => number; markerPx?: number },
): number {
  const measure = opts.measure ?? ((text: string) => estimateTextWidth(text));
  const longest = names.reduce((max, name) => Math.max(max, measure(name)), 0);
  const marker = opts.withMarker ? (opts.markerPx ?? BLOCK_MARKER_PX) : 0;
  const needed = Math.ceil(longest) + marker + BLOCK_PADDING_X_PX;
  return Math.max(BLOCK_MIN_WIDTH_PX, needed);
}

/** Kleinste Pixel-pro-Minute-Zahl, bei der ein Spielblock noch alle Texte zeigt. */
export function minPxPerMinute(opts: {
  orientation: Orientation;
  gameDurationMin: number;
  /** Mindesthöhe eines Blocks (siehe {@link blockMetrics}). */
  blockHeightPx?: number;
  /** Benötigte Blockbreite im Querformat (siehe {@link blockMinWidth}). */
  blockWidthPx?: number;
}): number {
  const duration = Math.max(1, opts.gameDurationMin);
  const needed =
    opts.orientation === 'vertical'
      ? (opts.blockHeightPx ?? blockMetrics().blockHeightPx)
      : Math.max(BLOCK_MIN_WIDTH_PX, opts.blockWidthPx ?? 0);
  return Math.max(1, Math.ceil(needed / duration));
}

/**
 * Mindestbreite einer Feld-Bahn im Hochformat: Block plus Rand je Seite plus
 * linke Trennlinie, damit der Block seine volle Breite bekommt.
 */
export function laneMinWidth(blockWidthPx: number): number {
  return Math.max(LANE_MIN_WIDTH_PX, blockWidthPx + 2 * LANE_INSET_PX + LANE_BORDER_PX);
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
