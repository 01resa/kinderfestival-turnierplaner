/**
 * Vereinskennzeichnung neben Teamnamen: Farbpunkt oder – im Logo-Modus und
 * wenn vorhanden – das verkleinerte Vereinslogo. Größen sind in `em`, damit
 * sie der umgebenden Schrift folgen (Logo höchstens 1,5 × Schrifthöhe).
 */
import Box from '@mui/material/Box';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import type { Club, ClubMarker as ClubMarkerMode } from '../domain/model';
import { t } from '../i18n';
import { useStore } from '../state/store';
import { outlineSx } from './clubColorSx';

/** Gewählter Modus und ob überhaupt ein Verein ein Logo hat. */
export function useClubMarkerMode(): { mode: ClubMarkerMode; hasLogos: boolean } {
  const stored = useStore((s) => s.tournament.display?.clubMarker ?? 'color');
  const hasLogos = useStore((s) => s.tournament.clubs.some((c) => !!c.logo));
  return { mode: hasLogos ? stored : 'color', hasLogos };
}

/** Logo des Vereins, wenn es im gewählten Modus angezeigt werden soll. */
export function markerLogo(club: Club | undefined, mode: ClubMarkerMode): string | undefined {
  return mode === 'logo' ? club?.logo : undefined;
}

/**
 * `className` wird weitergereicht – MUI setzt darüber z. B. die Abstände,
 * wenn der Marker als `icon` eines Chips dient.
 */
export function ClubMarker(props: { club: Club | undefined; mode: ClubMarkerMode; className?: string }) {
  const logo = markerLogo(props.club, props.mode);
  const className = (base: string) => (props.className ? `${base} ${props.className}` : base);
  if (logo) {
    return (
      <Box
        component="img"
        src={logo}
        alt=""
        aria-hidden
        className={className('club-logo')}
        sx={{
          display: 'inline-block',
          height: '1.5em',
          width: 'auto',
          maxWidth: '1.5em',
          objectFit: 'contain',
          flexShrink: 0,
          verticalAlign: 'middle',
        }}
      />
    );
  }
  const color = props.club?.color;
  return (
    <Box
      component="span"
      aria-hidden
      className={className('club-dot')}
      sx={[
        {
          display: 'inline-block',
          width: '0.75em',
          height: '0.75em',
          boxSizing: 'border-box',
          borderRadius: '50%',
          bgcolor: color ?? 'text.disabled',
          flexShrink: 0,
          printColorAdjust: 'exact',
          WebkitPrintColorAdjust: 'exact',
        },
        // Kaum sichtbare Farben (Weiß/Gelb hell, Schwarz dunkel) bekommen einen Rand.
        ...outlineSx(color),
      ]}
    />
  );
}

/** Umschalter Farbe/Logo; ohne Logos ist „Logo“ deaktiviert. */
export function ClubMarkerToggle() {
  const { mode, hasLogos } = useClubMarkerMode();
  const setClubMarker = useStore((s) => s.setClubMarker);
  return (
    <Tooltip title={hasLogos ? '' : t('display.marker.noLogos')}>
      <ToggleButtonGroup
        exclusive
        size="small"
        value={mode}
        aria-label={t('display.marker')}
        className="no-print"
        onChange={(_, v: ClubMarkerMode | null) => v && setClubMarker(v)}
      >
        <ToggleButton value="color">{t('display.marker.color')}</ToggleButton>
        <ToggleButton value="logo" disabled={!hasLogos}>
          {t('display.marker.logo')}
        </ToggleButton>
      </ToggleButtonGroup>
    </Tooltip>
  );
}
