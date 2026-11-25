import { describe, expect, it } from 'vitest';
import {
  blockMinWidth,
  BLOCK_LINE_PX,
  BLOCK_MARKER_PX,
  BLOCK_PADDING_X_PX,
  BLOCK_LINES,
  BLOCK_MIN_WIDTH_PX,
  BLOCK_PADDING_PX,
  BLOCK_FONT_PX,
  BLOCK_INSET_PX,
  blockMetrics,
  clampZoom,
  horizontalLanePx,
  LOGO_BORDER,
  LOGO_GAP,
  minPxPerMinute,
  TICK_MIN_SPACING,
  tickStep,
  laneMinWidth,
  LANE_MIN_WIDTH_PX,
  zoomLevels,
  type Orientation,
} from './gridLayout';

const durations = [5, 8, 10, 12, 15, 20, 60, 120];

describe('minPxPerMinute', () => {
  it.each(durations)('lässt im Hochformat bei %i Minuten Platz für vier Zeilen', (d) => {
    const ppm = minPxPerMinute({ orientation: 'vertical', gameDurationMin: d });
    expect(d * ppm).toBeGreaterThanOrEqual(BLOCK_LINES * BLOCK_LINE_PX + BLOCK_PADDING_PX);
    // und ist dabei minimal
    if (ppm > 1) expect(d * (ppm - 1)).toBeLessThan(BLOCK_LINES * BLOCK_LINE_PX + BLOCK_PADDING_PX);
  });

  it.each(durations)('lässt im Querformat bei %i Minuten Platz für die Teamnamen', (d) => {
    const ppm = minPxPerMinute({ orientation: 'horizontal', gameDurationMin: d });
    expect(d * ppm).toBeGreaterThanOrEqual(BLOCK_MIN_WIDTH_PX);
    if (ppm > 1) expect(d * (ppm - 1)).toBeLessThan(BLOCK_MIN_WIDTH_PX);
  });

  it('berücksichtigt eine größere Blockhöhe', () => {
    const normal = minPxPerMinute({ orientation: 'vertical', gameDurationMin: 10 });
    const large = minPxPerMinute({ orientation: 'vertical', gameDurationMin: 10, blockHeightPx: 108 });
    expect(large).toBeGreaterThan(normal);
    expect(10 * large).toBeGreaterThanOrEqual(108);
  });

  it('liefert mindestens 1 px/Minute, auch bei ungültiger Dauer', () => {
    expect(minPxPerMinute({ orientation: 'vertical', gameDurationMin: 600 })).toBe(1);
    expect(minPxPerMinute({ orientation: 'vertical', gameDurationMin: 0 })).toBeGreaterThan(0);
  });
});

describe('zoomLevels', () => {
  it.each([1, 2, 7, 9, 28])('beginnt bei der Mindeststufe %i und steigt streng an', (min) => {
    const levels = zoomLevels(min);
    expect(levels[0]).toBe(min);
    for (let i = 1; i < levels.length; i++) expect(levels[i]!).toBeGreaterThan(levels[i - 1]!);
  });

  it('bietet bei üblichen Spieldauern fünf Stufen bis zum Dreifachen', () => {
    expect(zoomLevels(9)).toEqual([9, 11, 14, 18, 27]);
  });

  it('begrenzt gespeicherte Zoomstufen', () => {
    const levels = zoomLevels(9);
    expect(clampZoom(-1, levels)).toBe(0);
    expect(clampZoom(2, levels)).toBe(2);
    expect(clampZoom(99, levels)).toBe(levels.length - 1);
    expect(clampZoom(Number.NaN, levels)).toBe(0);
  });
});

describe('tickStep', () => {
  it.each<[Orientation, number]>([
    ['vertical', 1],
    ['vertical', 3],
    ['vertical', 9],
    ['vertical', 27],
    ['horizontal', 2],
    ['horizontal', 10],
    ['horizontal', 14],
    ['horizontal', 42],
  ])('hält im %s-Format bei %i px/Minute den Mindestabstand ein', (orientation, ppm) => {
    const step = tickStep(ppm, orientation);
    expect(step * ppm).toBeGreaterThanOrEqual(Math.min(TICK_MIN_SPACING[orientation], 60 * ppm));
    expect([5, 10, 15, 30, 60]).toContain(step);
  });

  it('wählt bei hohem Zoom die feinste Teilung', () => {
    expect(tickStep(27, 'vertical')).toBe(5);
  });
});

describe('blockMinWidth', () => {
  const measure = (text: string) => text.length * 7;

  it('reicht für den längsten Namen samt Kennzeichnung und Rand', () => {
    const names = ['FC A', 'FC Musterhausen III', 'SV B'];
    expect(blockMinWidth(names, { withMarker: false, measure })).toBe(19 * 7 + BLOCK_PADDING_X_PX);
    expect(blockMinWidth(names, { withMarker: true, measure })).toBe(19 * 7 + BLOCK_MARKER_PX + BLOCK_PADDING_X_PX);
  });

  it('unterschreitet die Mindestbreite nie', () => {
    expect(blockMinWidth(['A'], { withMarker: true, measure })).toBe(BLOCK_MIN_WIDTH_PX);
    expect(blockMinWidth([], { withMarker: false })).toBe(BLOCK_MIN_WIDTH_PX);
  });

  it('schätzt ohne Messfunktion', () => {
    expect(blockMinWidth(['X'.repeat(40)], { withMarker: false })).toBeGreaterThan(BLOCK_MIN_WIDTH_PX);
  });

  it('bestimmt Zoom (Querformat) und Bahnbreite (Hochformat) aus der Blockbreite', () => {
    const width = 230;
    const ppm = minPxPerMinute({ orientation: 'horizontal', gameDurationMin: 10, blockWidthPx: width });
    expect(10 * ppm).toBeGreaterThanOrEqual(width);
    // Rand je Seite plus 1 px Trennlinie der Bahn.
    expect(laneMinWidth(width)).toBe(width + 2 * BLOCK_INSET_PX + 1);
    expect(laneMinWidth(10)).toBe(LANE_MIN_WIDTH_PX);
  });
});

describe('blockMetrics', () => {
  it('liefert bei Standardschrift die bisherigen Maße', () => {
    expect(blockMetrics()).toEqual({ fontPx: 12, lineHeightPx: BLOCK_LINE_PX, blockHeightPx: 84, markerPx: BLOCK_MARKER_PX });
    expect(blockMetrics(BLOCK_FONT_PX).blockHeightPx).toBe(BLOCK_LINES * BLOCK_LINE_PX + BLOCK_PADDING_PX);
    expect(minPxPerMinute({ orientation: 'vertical', gameDurationMin: 10 })).toBe(9);
  });

  // Issue #5: Bei 20 px Grundschrift ist die Blockschrift 15 px und das Logo 22,5 px –
  // mit festen 18-px-Zeilen ragte es in den Rahmen.
  it.each([12, 13.5, 15, 18, 24])('lässt bei %f px Schrift Logos innerhalb von Rahmen und Luft', (fontPx) => {
    const { lineHeightPx, blockHeightPx, markerPx } = blockMetrics(fontPx);
    const logoPx = 1.5 * fontPx;
    expect(lineHeightPx).toBeGreaterThanOrEqual(logoPx);
    // Logo-Modus: Rahmen + Luft oben und unten, der Rest verteilt sich auf vier Zeilen.
    expect((blockHeightPx - 2 * (LOGO_BORDER + LOGO_GAP)) / BLOCK_LINES).toBeGreaterThanOrEqual(logoPx);
    expect(markerPx).toBeGreaterThanOrEqual(logoPx);
    // Bei der kleinsten Zoomstufe bekommt der Block mindestens diese Höhe.
    for (const d of durations) {
      expect(d * minPxPerMinute({ orientation: 'vertical', gameDurationMin: d, blockHeightPx })).toBeGreaterThanOrEqual(
        blockHeightPx,
      );
    }
  });

  it('lässt Luft zwischen Logo-Rahmen und Inhalt', () => {
    expect(LOGO_GAP).toBeGreaterThan(0);
    expect(2 * (LOGO_BORDER + LOGO_GAP)).toBe(BLOCK_PADDING_PX);
  });

  it('fällt bei ungültiger Schriftgröße auf die Standardmaße zurück', () => {
    expect(blockMetrics(Number.NaN)).toEqual(blockMetrics());
    expect(blockMetrics(0)).toEqual(blockMetrics());
  });
});

describe('horizontalLanePx', () => {
  it.each([84, 104, 120])('gibt einem %i px hohen Block trotz Rand und Trennlinie die volle Höhe', (h) => {
    // Bahnhöhe − Rand oben/unten − 1 px Trennlinie = Blockhöhe
    expect(horizontalLanePx(h) - 2 * BLOCK_INSET_PX - 1).toBe(h);
  });

  it('nutzt ohne Angabe die Standard-Blockhöhe', () => {
    expect(horizontalLanePx()).toBe(horizontalLanePx(blockMetrics().blockHeightPx));
  });
});
