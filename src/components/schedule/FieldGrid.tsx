import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import RepeatIcon from '@mui/icons-material/Repeat';
import StayCurrentLandscapeIcon from '@mui/icons-material/StayCurrentLandscape';
import StayCurrentPortraitIcon from '@mui/icons-material/StayCurrentPortrait';
import ViewWeekIcon from '@mui/icons-material/ViewWeek';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import ZoomInIcon from '@mui/icons-material/ZoomIn';
import ZoomOutIcon from '@mui/icons-material/ZoomOut';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { contrastText } from '../../domain/color';
import type { ClubMarker as ClubMarkerMode } from '../../domain/model';
import { addMinutes, diffMinutes, nowLocal, timeOf } from '../../domain/time';
import { t } from '../../i18n';
import { ClubMarker, ClubMarkerToggle, markerLogo, useClubMarkerMode } from '../ClubMarker';
import { outlineSx } from '../clubColorSx';
import { SectionTitle } from '../common';
import {
  blockMetrics,
  blockMinWidth,
  BLOCK_FONT_PX,
  BLOCK_INSET_PX,
  BLOCK_LINES,
  clampZoom,
  estimateTextWidth,
  horizontalLanePx,
  laneMinWidth,
  LOGO_BORDER,
  LOGO_GAP,
  minPxPerMinute,
  tickStep as tickStepFor,
  zoomLevels,
  type Orientation,
} from './gridLayout';
import { useScheduleView, type MatchView } from './useScheduleView';

const AXIS_WIDTH = 64; // Breite der Zeitachse im Hochformat
const AXIS_HEIGHT = 40; // Höhe der Zeitachse im Querformat
const HEADER_HEIGHT = 44; // Höhe der Feld-Köpfe im Hochformat
const LANE_HEADER_WIDTH = 120; // Breite der Feld-Köpfe im Querformat
const FALLBACK_COLOR = '#616161';
const PREF_KEY = 'kft:grid';

function loadPrefs(): { orientation: Orientation; zoom: number } {
  try {
    const raw = JSON.parse(localStorage.getItem(PREF_KEY) ?? '{}') as Partial<{ orientation: Orientation; zoom: number }>;
    return { orientation: raw.orientation === 'horizontal' ? 'horizontal' : 'vertical', zoom: Number.isInteger(raw.zoom) ? Number(raw.zoom) : 0 };
  } catch {
    return { orientation: 'vertical', zoom: 0 };
  }
}

let measureCtx: CanvasRenderingContext2D | null | undefined;
let measureFontPx = 0;

/**
 * Tatsächliche Schriftgröße der Spielblöcke (`0.75rem`) in px. Folgt der
 * Grundschrift des Browsers; ohne lesbaren Wert gilt {@link BLOCK_FONT_PX}.
 */
function blockFontPx(): number {
  const root = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  return Number.isFinite(root) && root > 0 ? (root * BLOCK_FONT_PX) / 16 : BLOCK_FONT_PX;
}

/** Misst Text in der Blockschrift; ohne Canvas (Tests) wird geschätzt. */
function measureBlockText(text: string, fontPx: number): number {
  if (measureCtx === undefined) {
    try {
      measureCtx = document.createElement('canvas').getContext('2d');
    } catch {
      measureCtx = null;
    }
  }
  if (measureCtx && measureFontPx !== fontPx) {
    const family = getComputedStyle(document.body).fontFamily || 'Roboto, sans-serif';
    measureCtx.font = `${fontPx}px ${family}`;
    measureFontPx = fontPx;
  }
  return measureCtx ? measureCtx.measureText(text).width : estimateTextWidth(text, fontPx);
}

/** Aktuelle Uhrzeit, minütlich aktualisiert. */
function useNow(): string {
  const [now, setNow] = useState(() => nowLocal());
  useEffect(() => {
    const id = setInterval(() => setNow(nowLocal()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** Eine Textzeile im Spielblock; zu lange Namen enden mit „…“. */
function BlockLine(props: { children: ReactNode; color?: string; bold?: boolean; testId?: string }) {
  return (
    <Box
      data-testid={props.testId}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 0.5,
        minWidth: 0,
        color: props.color,
        fontWeight: props.bold ? 600 : 400,
        '& > .line-text': { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      }}
    >
      {props.children}
    </Box>
  );
}

/**
 * Spielblock mit vier Zeilen: Uhrzeit, Team 1, „–“, Team 2.
 * Farbmodus: Hintergrund oben/unten in den Vereinsfarben geteilt.
 * Logomodus: neutraler Hintergrund, nur der Rahmen oben/unten geteilt, Logos vor den Namen.
 */
function MatchBlock(props: {
  m: MatchView;
  style: CSSProperties;
  dimmed: boolean;
  marker: ClubMarkerMode;
  lineHeightPx: number;
}) {
  const { m } = props;
  const conflict = m.derby || m.meeting > 1;
  const label = t('grid.matchLabel', { time: timeOf(m.start), field: m.fieldName, home: m.homeName, away: m.awayName });
  const flags = [m.derby && t('schedule.flag.derby.long'), m.meeting > 1 && t('schedule.flag.repeat.long', { n: m.meeting })]
    .filter(Boolean)
    .join('. ');
  const home = m.homeClub?.color ?? FALLBACK_COLOR;
  const away = m.awayClub?.color ?? FALLBACK_COLOR;
  const logoMode = props.marker === 'logo';
  const homeText = logoMode ? undefined : contrastText(home);
  const awayText = logoMode ? undefined : contrastText(away);
  const printExact = { printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' } as const;
  const half = (color: string, top: boolean) =>
    ({
      content: '""',
      position: 'absolute',
      left: 0,
      right: 0,
      ...(top ? { top: 0, bottom: '50%' } : { top: '50%', bottom: 0 }),
      border: `${LOGO_BORDER}px solid ${color}`,
      ...(top
        ? { borderBottom: 'none', borderTopLeftRadius: 'inherit', borderTopRightRadius: 'inherit' }
        : { borderTop: 'none', borderBottomLeftRadius: 'inherit', borderBottomRightRadius: 'inherit' }),
      pointerEvents: 'none',
      ...printExact,
    }) as const;

  return (
    <Tooltip title={flags ? `${label}. ${flags}` : label}>
      <Box
        role="listitem"
        tabIndex={0}
        aria-label={flags ? `${label}. ${flags}` : label}
        className="match-block"
        data-marker={props.marker}
        sx={{
          position: 'absolute',
          ...props.style,
          boxSizing: 'border-box',
          borderRadius: 1, // 12 px – halb so rund wie zuvor, damit die Uhrzeit frei bleibt
          display: 'grid',
          gridTemplateRows: `repeat(${BLOCK_LINES}, minmax(0, 1fr))`,
          px: 1,
          // Logo-Modus: Rahmen plus Luft, damit Logos den Rahmen nicht berühren.
          py: logoMode ? `${LOGO_BORDER + LOGO_GAP}px` : 0,
          overflow: 'hidden',
          fontSize: `${BLOCK_FONT_PX / 16}rem`,
          lineHeight: `${props.lineHeightPx}px`,
          opacity: props.dimmed ? 0.3 : 1,
          outline: conflict ? '3px solid' : 'none',
          outlineColor: m.derby ? 'warning.main' : 'error.main',
          outlineOffset: conflict ? '-3px' : 0,
          boxShadow: 1,
          cursor: 'default',
          ...(logoMode
            ? {
                bgcolor: 'background.paper',
                color: 'text.primary',
                '&::before': half(home, true),
                '&::after': half(away, false),
              }
            : { background: `linear-gradient(180deg, ${home} 0 50%, ${away} 50% 100%)` }),
          '&:focus-visible': { outline: '3px solid', outlineColor: 'primary.main', outlineOffset: 2, zIndex: 3 },
          '@media print': printExact,
        }}
      >
        <BlockLine color={homeText} bold>
          <span className="line-text" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {timeOf(m.start)}
          </span>
          {m.derby && <WarningAmberIcon sx={{ fontSize: 14 }} aria-hidden />}
          {m.meeting > 1 && <RepeatIcon sx={{ fontSize: 14 }} aria-hidden />}
        </BlockLine>
        <BlockLine color={homeText} testId="block-home">
          {logoMode && <ClubMarker club={m.homeClub} mode={props.marker} />}
          <span className="line-text">{m.homeName}</span>
        </BlockLine>
        <BlockLine color={awayText}>
          <span className="line-text" aria-hidden>
            –
          </span>
        </BlockLine>
        <BlockLine color={awayText} testId="block-away">
          {logoMode && <ClubMarker club={m.awayClub} mode={props.marker} />}
          <span className="line-text">{m.awayName}</span>
        </BlockLine>
      </Box>
    </Tooltip>
  );
}

/** Unten: grafische Übersicht – pro Feld eine Bahn, Zeit als Achse. */
export function FieldGrid(props: { highlightTeamId: string }) {
  const { schedule, matches, tournament } = useScheduleView();
  const { mode: marker } = useClubMarkerMode();
  const [prefs, setPrefs] = useState(loadPrefs);
  const now = useNow();

  useEffect(() => {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
    } catch {
      /* ignorieren */
    }
  }, [prefs]);

  // Grundlage für den Mindestzoom: Blockmaße für die tatsächliche Schriftgröße, Breite
  // des längsten Teamnamens und das kürzeste tatsächlich geplante Spiel. Nicht die
  // eingestellte Spieldauer – ein veralteter Plan kann noch kürzere Spiele enthalten.
  // Gemerkt, weil `useNow` minütlich neu rendert; eine geänderte Grundschrift greift
  // beim nächsten Neuberechnen (z. B. neu laden).
  const sizing = useMemo(() => {
    const metrics = blockMetrics(blockFontPx());
    const names = [...new Set(matches.flatMap((m) => [m.homeName, m.awayName]))];
    const blockWidth = blockMinWidth(names, {
      withMarker: marker === 'logo',
      markerPx: metrics.markerPx,
      measure: (text) => measureBlockText(text, metrics.fontPx),
    });
    const durations = matches.map((m) => diffMinutes(m.start, m.end)).filter((d) => d > 0);
    const shortestGame = durations.length > 0 ? Math.min(...durations) : 1;
    return { metrics, blockWidth, shortestGame };
  }, [matches, marker]);

  if (!schedule || matches.length === 0) return null;

  const { orientation } = prefs;
  const vertical = orientation === 'vertical';
  // Nur so weit verkleinern, dass jeder Block alle vier Zeilen und den längsten Teamnamen ganz zeigt.
  const { metrics, blockWidth, shortestGame } = sizing;
  const levels = zoomLevels(
    minPxPerMinute({
      orientation,
      gameDurationMin: shortestGame,
      blockHeightPx: metrics.blockHeightPx,
      blockWidthPx: blockWidth,
    }),
  );
  const laneWidth = laneMinWidth(blockWidth);
  const zoom = clampZoom(prefs.zoom, levels);
  const ppm = levels[zoom]!;
  const start = tournament.config.start;
  const end = schedule.summary.end ?? start;
  const total = diffMinutes(start, end) + 5;
  const length = total * ppm;
  const fieldIds = [...new Set([...tournament.fields.map((f) => f.id), ...matches.map((m) => m.fieldId)])];
  const lanes = fieldIds.map((id) => ({
    id,
    name: tournament.fields.find((f) => f.id === id)?.name ?? t('schedule.deletedField'),
    type: tournament.fields.find((f) => f.id === id)?.type,
  }));
  const nowOffset = diffMinutes(start, now);
  const showNow = now.slice(0, 10) === start.slice(0, 10) && nowOffset >= -5 && nowOffset <= total;

  const tickStep = tickStepFor(ppm, orientation);
  const ticks: number[] = [];
  for (let m = 0; m <= total; m += tickStep) ticks.push(m);

  const clubsInPlan = tournament.clubs.filter((c) => tournament.teams.some((tm) => tm.clubId === c.id));
  const setZoom = (next: number) => setPrefs((p) => ({ ...p, zoom: clampZoom(next, levels) }));

  return (
    <Card component="section" aria-labelledby="grid-heading">
      <CardContent>
        <SectionTitle
          id="grid-heading"
          icon={<ViewWeekIcon />}
          actions={
            <Stack direction="row" useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.5 }} className="no-print">
              <ClubMarkerToggle />
              <Tooltip title={t('grid.zoomOut')}>
                <span>
                  <IconButton aria-label={t('grid.zoomOut')} disabled={zoom <= 0} onClick={() => setZoom(zoom - 1)}>
                    <ZoomOutIcon />
                  </IconButton>
                </span>
              </Tooltip>
              <Tooltip title={t('grid.zoomIn')}>
                <span>
                  <IconButton
                    aria-label={t('grid.zoomIn')}
                    disabled={zoom >= levels.length - 1}
                    onClick={() => setZoom(zoom + 1)}
                  >
                    <ZoomInIcon />
                  </IconButton>
                </span>
              </Tooltip>
              <ToggleButtonGroup
                exclusive
                size="small"
                value={orientation}
                aria-label={t('grid.orientation')}
                onChange={(_, v: Orientation | null) => v && setPrefs((p) => ({ ...p, orientation: v }))}
              >
                <ToggleButton value="vertical" aria-label={t('grid.vertical')}>
                  <StayCurrentPortraitIcon />
                </ToggleButton>
                <ToggleButton value="horizontal" aria-label={t('grid.horizontal')}>
                  <StayCurrentLandscapeIcon />
                </ToggleButton>
              </ToggleButtonGroup>
            </Stack>
          }
        >
          {t('grid.title')}
        </SectionTitle>

        <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 0.75, mb: 1.5 }} aria-label={t('grid.legend')}>
          {clubsInPlan.map((c) => {
            const logo = markerLogo(c, marker);
            return logo ? (
              <Chip
                key={c.id}
                size="small"
                variant="outlined"
                icon={<ClubMarker club={c} mode={marker} />}
                label={c.name}
                sx={{ borderColor: c.color, borderWidth: 2, '@media print': { printColorAdjust: 'exact' } }}
              />
            ) : (
              <Chip
                key={c.id}
                size="small"
                label={c.name}
                sx={[
                  { bgcolor: c.color, color: contrastText(c.color), '@media print': { printColorAdjust: 'exact' } },
                  // Kaum sichtbare Farben (Weiß hell, Schwarz dunkel) bekommen einen Rand.
                  ...outlineSx(c.color),
                ]}
              />
            );
          })}
        </Stack>

        {/* Scrollbereich: Die Grafik darf in sich scrollen, die Seite selbst nicht. */}
        <Box
          sx={{
            overflow: 'auto',
            maxHeight: vertical ? { xs: '70vh', md: '80vh' } : 'none',
            border: 1,
            borderColor: 'divider',
            borderRadius: 3,
            bgcolor: 'surfaceContainer',
            '@media print': { maxHeight: 'none', overflow: 'visible' },
          }}
          tabIndex={0}
          role="region"
          aria-label={t('grid.title')}
        >
          <Box
            sx={{
              display: 'grid',
              position: 'relative',
              ...(vertical
                ? {
                    gridTemplateColumns: `${AXIS_WIDTH}px repeat(${lanes.length}, minmax(${laneWidth}px, 1fr))`,
                    gridTemplateRows: `${HEADER_HEIGHT}px ${length}px`,
                    minWidth: AXIS_WIDTH + lanes.length * laneWidth,
                  }
                : {
                    gridTemplateColumns: `${LANE_HEADER_WIDTH}px ${length}px`,
                    gridTemplateRows: `${AXIS_HEIGHT}px repeat(${lanes.length}, ${horizontalLanePx(metrics.blockHeightPx)}px)`,
                    width: 'max-content',
                    minWidth: '100%',
                  }),
            }}
          >
            {/* Ecke */}
            <Box sx={{ position: 'sticky', top: 0, left: 0, zIndex: 4, bgcolor: 'surfaceContainerHigh' }} />

            {/* Feld-Köpfe */}
            {lanes.map((lane, i) => (
              <Box
                key={lane.id}
                sx={{
                  position: 'sticky',
                  ...(vertical ? { top: 0, gridColumn: i + 2, gridRow: 1 } : { left: 0, gridColumn: 1, gridRow: i + 2 }),
                  zIndex: 3,
                  bgcolor: 'surfaceContainerHigh',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  px: 1,
                  borderLeft: vertical ? 1 : 0,
                  borderTop: vertical ? 0 : 1,
                  borderColor: 'divider',
                  minWidth: 0,
                }}
              >
                <Typography variant="subtitle2" noWrap component="div">
                  {lane.name}
                </Typography>
                {lane.type && (
                  <Typography variant="caption" color="text.secondary" noWrap component="div" sx={{ lineHeight: 1 }}>
                    {t(`fields.type.${lane.type}`)}
                  </Typography>
                )}
              </Box>
            ))}

            {/* Zeitachse */}
            <Box
              aria-hidden
              className="grid-axis"
              sx={{
                position: 'sticky',
                ...(vertical ? { left: 0, gridColumn: 1, gridRow: 2 } : { top: 0, gridColumn: 2, gridRow: 1 }),
                zIndex: 2,
                bgcolor: 'surfaceContainerHigh',
              }}
            >
              {ticks.map((m) => {
                const time = timeOf(addMinutes(start, m));
                return (
                  <Typography
                    key={m}
                    variant="body2"
                    color={time.endsWith(':00') ? 'text.primary' : 'text.secondary'}
                    sx={{
                      position: 'absolute',
                      ...(vertical
                        ? { top: Math.max(0, m * ppm - 10), right: 8 }
                        : { left: m * ppm + 4, top: (AXIS_HEIGHT - 20) / 2 }),
                      fontVariantNumeric: 'tabular-nums',
                      fontWeight: time.endsWith(':00') ? 600 : 400,
                      lineHeight: '20px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {time}
                  </Typography>
                );
              })}
            </Box>

            {/* Bahnen mit Spielen */}
            {lanes.map((lane, i) => (
              <Box
                key={lane.id}
                role="list"
                aria-label={lane.name}
                sx={{
                  position: 'relative',
                  ...(vertical ? { gridColumn: i + 2, gridRow: 2 } : { gridColumn: 2, gridRow: i + 2 }),
                  borderLeft: vertical ? 1 : 0,
                  borderTop: vertical ? 0 : 1,
                  borderColor: 'divider',
                  backgroundImage: (theme) =>
                    `repeating-linear-gradient(${vertical ? '180deg' : '90deg'}, transparent 0 ${tickStep * ppm - 1}px, ${theme.vars?.palette.divider ?? theme.palette.divider} ${tickStep * ppm - 1}px ${tickStep * ppm}px)`,
                }}
              >
                {matches
                  .filter((m) => m.fieldId === lane.id)
                  .map((m) => {
                    const offset = diffMinutes(start, m.start) * ppm;
                    const size = diffMinutes(m.start, m.end) * ppm;
                    const style: CSSProperties = vertical
                      ? { top: offset, height: size, left: BLOCK_INSET_PX, right: BLOCK_INSET_PX }
                      : { left: offset, width: size, top: BLOCK_INSET_PX, bottom: BLOCK_INSET_PX };
                    const dimmed =
                      !!props.highlightTeamId &&
                      m.homeTeamId !== props.highlightTeamId &&
                      m.awayTeamId !== props.highlightTeamId;
                    return (
                      <MatchBlock
                        key={m.id}
                        m={m}
                        style={style}
                        dimmed={dimmed}
                        marker={marker}
                        lineHeightPx={metrics.lineHeightPx}
                      />
                    );
                  })}
              </Box>
            ))}

            {/* „Jetzt“-Markierung */}
            {showNow && (
              <Box
                aria-label={`${t('grid.now')}: ${timeOf(now)}`}
                role="img"
                sx={{
                  position: 'absolute',
                  zIndex: 2,
                  pointerEvents: 'none',
                  bgcolor: 'error.main',
                  ...(vertical
                    ? { left: AXIS_WIDTH, right: 0, height: 2, top: HEADER_HEIGHT + nowOffset * ppm }
                    : { top: AXIS_HEIGHT, bottom: 0, width: 2, left: LANE_HEADER_WIDTH + nowOffset * ppm }),
                }}
              >
                <Box
                  component="span"
                  sx={{
                    position: 'absolute',
                    ...(vertical ? { left: 0, top: -10 } : { top: 0, left: 4 }),
                    bgcolor: 'error.main',
                    color: 'error.contrastText',
                    fontSize: '0.6875rem',
                    px: 0.5,
                    borderRadius: 1,
                  }}
                >
                  {t('grid.now')}
                </Box>
              </Box>
            )}
          </Box>
        </Box>
      </CardContent>
    </Card>
  );
}
