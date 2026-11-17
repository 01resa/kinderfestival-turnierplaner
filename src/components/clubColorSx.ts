/**
 * Eine gemeinsame Regel, wann Vereinsfarben einen Rand brauchen – für
 * Farbpunkte, Paletten-Felder, Legenden-Chips und das Paletten-Symbol.
 * Hell und dunkel werden getrennt bewertet (Weiß im hellen, Schwarz im
 * dunklen Design).
 */
import type { SystemStyleObject } from '@mui/system';
import type { Theme } from '@mui/material/styles';
import { needsOutline, type ColorScheme } from '../domain/color';

type SxPart = SystemStyleObject<Theme> | ((theme: Theme) => SystemStyleObject<Theme>);

function perScheme(color: string | undefined, style: (outline: boolean, scheme: ColorScheme) => SystemStyleObject<Theme>): SxPart[] {
  const light = !!color && needsOutline(color, 'light');
  const dark = !!color && needsOutline(color, 'dark');
  // Das Ergebnis landet als verschachtelter Selektor im sx und wird dort mit
  // Theme-Kurzschreibweisen (z. B. 'text.secondary') aufgelöst.
  type DarkStyles = Parameters<Theme['applyStyles']>[1];
  return [style(light, 'light'), (theme: Theme) => theme.applyStyles('dark', style(dark, 'dark') as DarkStyles)];
}

/** 1-px-Rand, der nur bei kaum sichtbaren Farben eingefärbt ist (Größe bleibt gleich). */
export function outlineSx(color: string | undefined): SxPart[] {
  return perScheme(color, (outline) => ({
    border: 1,
    borderStyle: 'solid',
    borderColor: outline ? 'text.secondary' : 'transparent',
  }));
}

/** Schatten-Kontur für Symbole in Vereinsfarbe (z. B. das Paletten-Symbol). */
export function outlineShadowSx(color: string | undefined): SxPart[] {
  return perScheme(color, (outline, scheme) => ({
    filter: outline ? `drop-shadow(0 0 1px ${scheme === 'light' ? 'rgba(0,0,0,.8)' : 'rgba(255,255,255,.8)'})` : 'none',
  }));
}
