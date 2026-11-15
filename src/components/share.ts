/** Datei-Export, Bild-Erzeugung und Teilen (z. B. in die Vereins-WhatsApp-Gruppe). */
import { exportFileName, type TournamentExporter } from '../data';
import type { Tournament } from '../domain/model';

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportTournament(tournament: Tournament, exporter: TournamentExporter) {
  const out = exporter.export(tournament);
  const blob = out instanceof Blob ? out : new Blob([out], { type: exporter.mimeType });
  downloadBlob(blob, exportFileName(tournament, exporter));
}

/**
 * Rendert ein DOM-Element als PNG. Auf Smartphones wird das Bild über das
 * native Teilen-Menü angeboten (WhatsApp & Co.), sonst heruntergeladen.
 */
export async function shareElementAsImage(element: HTMLElement, fileBase: string, title: string) {
  const { toBlob } = await import('html-to-image');
  const background = getComputedStyle(document.body).backgroundColor;
  const blob = await toBlob(element, {
    pixelRatio: Math.min(2, window.devicePixelRatio || 1) * 1.5,
    backgroundColor: background,
    filter: (node) => !(node instanceof HTMLElement && node.classList.contains('no-print')),
  });
  if (!blob) throw new Error('Kein Bild erzeugt');
  const file = new File([blob], `${fileBase}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return;
    } catch (err) {
      if ((err as DOMException).name === 'AbortError') return;
    }
  }
  downloadBlob(blob, file.name);
}

export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}
