/**
 * Farbhelfer für Vereinsfarben: Hex-Eingaben normalisieren, lesbare
 * Textfarbe wählen und die Hauptfarbe eines Logos bestimmen.
 * Reine Funktionen ohne DOM – im Test direkt prüfbar.
 */

/**
 * Normalisiert `#rgb`, `rgb`, `#rrggbb` und `rrggbb` zu `#RRGGBB`.
 * Ungültige Eingaben ergeben `null`.
 */
export function normalizeHex(input: string): string | null {
  const raw = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(raw)) {
    return `#${[...raw].map((c) => c + c).join('')}`.toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(raw)) return `#${raw}`.toUpperCase();
  return null;
}

function channels(hex: string): [number, number, number] {
  const n = normalizeHex(hex) ?? '#000000';
  return [1, 3, 5].map((i) => parseInt(n.slice(i, i + 2), 16)) as [number, number, number];
}

/** Relative Luminanz nach WCAG 2.x (0 = schwarz, 1 = weiß). */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Kontrastverhältnis zweier Farben nach WCAG (1 … 21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Schwarz oder Weiß – je nachdem, was auf `background` besser lesbar ist. */
export function contrastText(background: string): '#000' | '#fff' {
  return contrastRatio(background, '#000000') >= contrastRatio(background, '#FFFFFF') ? '#000' : '#fff';
}

export type ColorScheme = 'light' | 'dark';

/** Hintergrund, auf dem Vereinsfarben im jeweiligen Farbschema meist stehen (Karten/„paper“). */
export const SURFACE: Record<ColorScheme, string> = { light: '#FFFFFF', dark: '#171D17' };

/**
 * Hebt sich eine Vereinsfarbe im Farbschema kaum vom Hintergrund ab
 * (z. B. Weiß/Gelb im hellen, Schwarz im dunklen Design), braucht ein
 * Farbpunkt einen Rand, um sichtbar zu bleiben.
 */
export function needsOutline(color: string, scheme: ColorScheme): boolean {
  return contrastRatio(color, SURFACE[scheme]) < 1.5;
}

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/**
 * Hauptfarbe eines Logos aus RGBA-Pixeln (wie `ImageData.data`).
 *
 * Durchsichtige Pixel und der typische weiße/hellgraue Hintergrund werden
 * ignoriert. Die übrigen Pixel werden auf 4 Bit je Kanal quantisiert; der
 * häufigste Farbeimer gewinnt, zurückgegeben wird der Mittelwert seiner Pixel.
 * Besteht das Logo nur aus Hintergrund, zählt der Mittelwert aller deckenden
 * Pixel; ist alles durchsichtig, ergibt sich `null`.
 */
export function dominantColor(rgba: ArrayLike<number>): string | null {
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  let opaque = 0;
  let sr = 0;
  let sg = 0;
  let sb = 0;

  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const r = rgba[i]!;
    const g = rgba[i + 1]!;
    const b = rgba[i + 2]!;
    if (rgba[i + 3]! < 128) continue;
    opaque++;
    sr += r;
    sg += g;
    sb += b;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const saturation = max === 0 ? 0 : (max - min) / max;
    if (saturation < 0.12 && max > 230) continue; // weißer/hellgrauer Hintergrund

    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.n++;
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
    } else {
      buckets.set(key, { n: 1, r, g, b });
    }
  }

  let best: { n: number; r: number; g: number; b: number } | undefined;
  for (const bucket of buckets.values()) if (!best || bucket.n > best.n) best = bucket;
  if (best) return toHex(best.r / best.n, best.g / best.n, best.b / best.n);
  if (opaque > 0) return toHex(sr / opaque, sg / opaque, sb / opaque);
  return null;
}
