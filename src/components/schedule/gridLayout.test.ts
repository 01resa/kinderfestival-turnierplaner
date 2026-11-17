import { describe, expect, it } from 'vitest';
import {
  BLOCK_LINE_PX,
  BLOCK_LINES,
  BLOCK_MIN_WIDTH_PX,
  BLOCK_PADDING_PX,
  clampZoom,
  minPxPerMinute,
  TICK_MIN_SPACING,
  tickStep,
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

  it('berücksichtigt eine größere Zeilenhöhe', () => {
    const normal = minPxPerMinute({ orientation: 'vertical', gameDurationMin: 10 });
    const large = minPxPerMinute({ orientation: 'vertical', gameDurationMin: 10, lineHeightPx: 24 });
    expect(large).toBeGreaterThan(normal);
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
