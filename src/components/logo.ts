/**
 * Vereinslogos: Bild laden, verzerrungsfrei verkleinern, als Data-URL
 * speichern und die Hauptfarbe bestimmen. Der Browser-Teil (Canvas,
 * Zwischenablage) steckt hier; die Rechnungen sind reine Funktionen.
 */
import { dominantColor } from '../domain/color';
import { LOGO_MAX_LENGTH } from '../domain/model';

/** Längste Kante eines gespeicherten Logos in Pixeln. */
export const LOGO_SIZE = 128;

/** Dateitypen für den Datei-Dialog. SVG wird beim Laden gerastert. */
export const LOGO_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml';

export class LogoError extends Error {
  constructor(readonly code: 'invalid' | 'tooLarge') {
    super(code);
    this.name = 'LogoError';
  }
}

/** Skaliert `width × height` so, dass die längste Kante ≤ `max` ist – nie größer, Seitenverhältnis bleibt. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0 };
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Eigengröße eines geladenen Bilds. SVGs nur mit `viewBox` (ohne width/height)
 * melden in Firefox 0 × 0 – dann wird quadratisch gerastert; `drawImage` hält
 * dabei das Seitenverhältnis des SVG ein (preserveAspectRatio „meet“).
 */
export function intrinsicSize(width: number, height: number): { width: number; height: number } {
  return width > 0 && height > 0 ? { width, height } : { width: LOGO_SIZE, height: LOGO_SIZE };
}

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new LogoError('invalid'));
    };
    img.src = url;
  });
}

/**
 * Bereitet ein Bild als Vereinslogo auf: auf höchstens {@link LOGO_SIZE} px
 * verkleinern, als WebP (Fallback PNG) kodieren, Hauptfarbe ermitteln.
 */
export async function processLogo(blob: Blob): Promise<{ dataUrl: string; color: string | null }> {
  if (!blob.type.startsWith('image/')) throw new LogoError('invalid');
  const img = await loadImage(blob);
  const natural = intrinsicSize(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const { width, height } = fitWithin(natural.width, natural.height, LOGO_SIZE);
  if (width === 0) throw new LogoError('invalid');

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new LogoError('invalid');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  const color = dominantColor(ctx.getImageData(0, 0, width, height).data);
  let dataUrl = canvas.toDataURL('image/webp', 0.9);
  // Browser ohne WebP-Encoder liefern stillschweigend PNG – oder gar nichts Brauchbares.
  if (!dataUrl.startsWith('data:image/webp')) dataUrl = canvas.toDataURL('image/png');
  if (!dataUrl.startsWith('data:image/png') && !dataUrl.startsWith('data:image/webp')) throw new LogoError('invalid');
  if (dataUrl.length > LOGO_MAX_LENGTH) throw new LogoError('tooLarge');
  return { dataUrl, color };
}

/** Bild aus einem Einfüge-Ereignis (Strg+V), sonst `null`. */
export function imageFromClipboardData(data: DataTransfer | null): File | null {
  if (!data) return null;
  for (const item of Array.from(data.items ?? [])) {
    if (item.kind === 'file' && item.type.startsWith('image/')) return item.getAsFile();
  }
  for (const file of Array.from(data.files ?? [])) {
    if (file.type.startsWith('image/')) return file;
  }
  return null;
}

/** Gibt es die asynchrone Zwischenablage-API zum Lesen von Bildern? */
export function canReadClipboard(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.clipboard?.read === 'function';
}

/**
 * Liest ein Bild über die Zwischenablage-API. `null`, wenn kein Bild darin
 * liegt; wirft, wenn der Zugriff verweigert wird.
 */
export async function readClipboardImage(): Promise<Blob | null> {
  const items = await navigator.clipboard.read();
  for (const item of items) {
    const type = item.types.find((x) => x.startsWith('image/'));
    if (type) return item.getType(type);
  }
  return null;
}
