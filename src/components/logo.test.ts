import { describe, expect, it } from 'vitest';
import { fitWithin, imageFromClipboardData, intrinsicSize, LOGO_SIZE } from './logo';

describe('fitWithin', () => {
  it('verkleinert Querformat auf die Breite', () => {
    expect(fitWithin(1000, 500, LOGO_SIZE)).toEqual({ width: 128, height: 64 });
  });

  it('verkleinert Hochformat auf die Höhe', () => {
    expect(fitWithin(300, 600, LOGO_SIZE)).toEqual({ width: 64, height: 128 });
  });

  it('lässt kleine Bilder unverändert', () => {
    expect(fitWithin(40, 30, LOGO_SIZE)).toEqual({ width: 40, height: 30 });
  });

  it('behält extreme Seitenverhältnisse bei, mindestens 1 px', () => {
    expect(fitWithin(5000, 10, LOGO_SIZE)).toEqual({ width: 128, height: 1 });
  });

  it('meldet leere Bilder als 0 × 0', () => {
    expect(fitWithin(0, 100, LOGO_SIZE)).toEqual({ width: 0, height: 0 });
    expect(fitWithin(Number.NaN, 100, LOGO_SIZE)).toEqual({ width: 0, height: 0 });
  });
});

describe('imageFromClipboardData', () => {
  const file = (type: string) => new File(['x'], 'bild', { type });
  const data = (files: File[]) =>
    ({
      items: files.map((f) => ({ kind: 'file', type: f.type, getAsFile: () => f })),
      files,
    }) as unknown as DataTransfer;

  it('findet ein eingefügtes Bild', () => {
    const png = file('image/png');
    expect(imageFromClipboardData(data([file('text/plain'), png]))).toBe(png);
  });

  it('ignoriert Text und leere Zwischenablagen', () => {
    expect(imageFromClipboardData(data([file('text/plain')]))).toBeNull();
    expect(imageFromClipboardData(null)).toBeNull();
  });
});

describe('intrinsicSize', () => {
  it('übernimmt eine bekannte Bildgröße', () => {
    expect(intrinsicSize(400, 500)).toEqual({ width: 400, height: 500 });
  });

  it('rastert SVGs ohne Größenangabe (Firefox meldet 0 × 0) quadratisch', () => {
    expect(intrinsicSize(0, 0)).toEqual({ width: LOGO_SIZE, height: LOGO_SIZE });
    expect(intrinsicSize(300, 0)).toEqual({ width: LOGO_SIZE, height: LOGO_SIZE });
  });
});
