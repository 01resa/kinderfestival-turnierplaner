import { describe, expect, it } from 'vitest';
import { contrastText, dominantColor, needsOutline, normalizeHex } from './color';

function pixels(list: Array<[number, number, number, number]>): Uint8ClampedArray {
  return new Uint8ClampedArray(list.flat());
}

function repeat(px: [number, number, number, number], n: number): Array<[number, number, number, number]> {
  return Array.from({ length: n }, () => px);
}

describe('normalizeHex', () => {
  it.each([
    ['#1565c0', '#1565C0'],
    ['1565c0', '#1565C0'],
    ['#fd0', '#FFDD00'],
    ['fd0', '#FFDD00'],
    ['  #ABCDEF ', '#ABCDEF'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeHex(input)).toBe(expected);
  });

  it.each(['', '#', '#12', '#12345', '#1234567', 'xyz', '#ggg000', 'rot'])('lehnt %j ab', (input) => {
    expect(normalizeHex(input)).toBeNull();
  });
});

describe('contrastText', () => {
  it('wählt Schwarz auf hellen und Weiß auf dunklen Farben', () => {
    expect(contrastText('#FFD700')).toBe('#000'); // Gold/Gelb
    expect(contrastText('#FFFFFF')).toBe('#000');
    expect(contrastText('#0D47A1')).toBe('#fff'); // Dunkelblau
    expect(contrastText('#000000')).toBe('#fff');
    expect(contrastText('#C62828')).toBe('#fff'); // Rot
  });

  it('umrandet Farben, die sich kaum vom Hintergrund abheben', () => {
    expect(needsOutline('#FFFFFF', 'light')).toBe(true);
    expect(needsOutline('#FDD835', 'light')).toBe(true);
    expect(needsOutline('#1565C0', 'light')).toBe(false);
    expect(needsOutline('#000000', 'light')).toBe(false);

    expect(needsOutline('#000000', 'dark')).toBe(true);
    expect(needsOutline('#171D17', 'dark')).toBe(true);
    expect(needsOutline('#FFFFFF', 'dark')).toBe(false);
    expect(needsOutline('#FDD835', 'dark')).toBe(false);
  });
});

describe('dominantColor', () => {
  it('findet die Logofarbe auf weißem Grund', () => {
    const data = pixels([...repeat([255, 255, 255, 255], 60), ...repeat([200, 20, 30, 255], 30), ...repeat([0, 0, 0, 255], 10)]);
    expect(dominantColor(data)).toBe('#C8141E');
  });

  it('ignoriert durchsichtige Pixel', () => {
    const data = pixels([...repeat([0, 200, 0, 0], 80), ...repeat([10, 60, 160, 255], 20)]);
    expect(dominantColor(data)).toBe('#0A3CA0');
  });

  it('mittelt innerhalb des häufigsten Farbeimers', () => {
    const data = pixels([...repeat([200, 20, 20, 255], 5), ...repeat([206, 26, 26, 255], 5), ...repeat([20, 20, 200, 255], 3)]);
    expect(dominantColor(data)).toBe('#CB1717');
  });

  it('wählt bei Schwarz-Weiß-Logos Schwarz', () => {
    const data = pixels([...repeat([255, 255, 255, 255], 70), ...repeat([0, 0, 0, 255], 30)]);
    expect(dominantColor(data)).toBe('#000000');
  });

  it('fällt bei reinem Weiß auf den Mittelwert zurück', () => {
    expect(dominantColor(pixels(repeat([250, 250, 250, 255], 10)))).toBe('#FAFAFA');
  });

  it('gibt null zurück, wenn alles durchsichtig ist', () => {
    expect(dominantColor(pixels(repeat([255, 0, 0, 0], 10)))).toBeNull();
    expect(dominantColor(new Uint8ClampedArray())).toBeNull();
  });
});
