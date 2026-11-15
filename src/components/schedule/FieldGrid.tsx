import { useEffect, useState, type CSSProperties } from 'react';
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
import { addMinutes, diffMinutes, nowLocal, timeOf } from '../../domain/time';
import { t } from '../../i18n';
import { SectionTitle } from '../common';
import { useScheduleView, type MatchView } from './useScheduleView';

type Orientation = 'vertical' | 'horizontal';
const ZOOM_LEVELS = [2, 3, 4, 6, 8] as const; // Pixel pro Minute
const AXIS = 48; // Breite/Höhe der Zeitachse
const LANE_MIN = 140; // Mindestbreite einer Feld-Bahn im Querformat
const PREF_KEY = 'kft:grid';

function loadPrefs(): { orientation: Orientation; zoom: number } {
  try {
    const raw = JSON.parse(localStorage.getItem(PREF_KEY) ?? '{}') as Partial<{ orientation: Orientation; zoom: number }>;
    return { orientation: raw.orientation === 'horizontal' ? 'horizontal' : 'vertical', zoom: Number.isInteger(raw.zoom) ? Number(raw.zoom) : 2 };
  } catch {
    return { orientation: 'vertical', zoom: 2 };
  }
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

function blockBackground(m: MatchView) {
  const a = m.homeClub?.color ?? '#616161';
  const b = m.awayClub?.color ?? '#616161';
  return a === b ? a : `linear-gradient(135deg, ${a} 0 50%, ${b} 50% 100%)`;
}

function MatchBlock(props: { m: MatchView; style: CSSProperties; dimmed: boolean; compact: boolean }) {
  const { m } = props;
  const conflict = m.derby || m.meeting > 1;
  const label = t('grid.matchLabel', { time: timeOf(m.start), field: m.fieldName, home: m.homeName, away: m.awayName });
  const flags = [m.derby && t('schedule.flag.derby.long'), m.meeting > 1 && t('schedule.flag.repeat.long', { n: m.meeting })]
    .filter(Boolean)
    .join('. ');
  return (
    <Tooltip title={flags ? `${label}. ${flags}` : label}>
      <Box
        role="listitem"
        tabIndex={0}
        aria-label={flags ? `${label}. ${flags}` : label}
        sx={{
          position: 'absolute',
          ...props.style,
          boxSizing: 'border-box',
          borderRadius: 2,
          background: blockBackground(m),
          color: '#fff',
          px: 0.75,
          py: 0.25,
          overflow: 'hidden',
          fontSize: '0.75rem',
          lineHeight: 1.25,
          opacity: props.dimmed ? 0.3 : 1,
          outline: conflict ? '3px solid' : 'none',
          outlineColor: m.derby ? 'warning.main' : 'error.main',
          outlineOffset: conflict ? '-3px' : 0,
          boxShadow: 1,
          textShadow: '0 1px 2px rgba(0,0,0,.6)',
          cursor: 'default',
          '&:focus-visible': { outline: '3px solid', outlineColor: 'primary.main', outlineOffset: 2, zIndex: 3 },
          '@media print': { printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' },
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, fontWeight: 500 }}>
          {timeOf(m.start)}
          {m.derby && <WarningAmberIcon sx={{ fontSize: 14 }} aria-hidden />}
          {m.meeting > 1 && <RepeatIcon sx={{ fontSize: 14 }} aria-hidden />}
        </Box>
        <Box sx={{ whiteSpace: props.compact ? 'nowrap' : 'normal', textOverflow: 'ellipsis', overflow: 'hidden' }}>
          {m.homeName} – {m.awayName}
        </Box>
      </Box>
    </Tooltip>
  );
}

/** Unten: grafische Übersicht – pro Feld eine Bahn, Zeit als Achse. */
export function FieldGrid(props: { highlightTeamId: string }) {
  const { schedule, matches, tournament } = useScheduleView();
  const [prefs, setPrefs] = useState(loadPrefs);
  const now = useNow();

  useEffect(() => {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
    } catch {
      /* ignorieren */
    }
  }, [prefs]);

  if (!schedule || matches.length === 0) return null;

  const { orientation } = prefs;
  const ppm = ZOOM_LEVELS[Math.min(Math.max(prefs.zoom, 0), ZOOM_LEVELS.length - 1)]!;
  const vertical = orientation === 'vertical';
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

  // Achsenbeschriftung alle 15 Minuten (bei hohem Zoom alle 5)
  const tickStep = ppm >= 6 ? 5 : ppm >= 3 ? 10 : 15;
  const ticks: number[] = [];
  for (let m = 0; m <= total; m += tickStep) ticks.push(m);

  const clubsInPlan = tournament.clubs.filter((c) => tournament.teams.some((tm) => tm.clubId === c.id));
  const laneSize = `minmax(${vertical ? 0 : 40}px, 1fr)`;

  return (
    <Card component="section" aria-labelledby="grid-heading">
      <CardContent>
        <SectionTitle
          id="grid-heading"
          icon={<ViewWeekIcon />}
          actions={
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }} className="no-print">
              <Tooltip title={t('grid.zoomOut')}>
                <span>
                  <IconButton
                    aria-label={t('grid.zoomOut')}
                    disabled={prefs.zoom <= 0}
                    onClick={() => setPrefs((p) => ({ ...p, zoom: p.zoom - 1 }))}
                  >
                    <ZoomOutIcon />
                  </IconButton>
                </span>
              </Tooltip>
              <Tooltip title={t('grid.zoomIn')}>
                <span>
                  <IconButton
                    aria-label={t('grid.zoomIn')}
                    disabled={prefs.zoom >= ZOOM_LEVELS.length - 1}
                    onClick={() => setPrefs((p) => ({ ...p, zoom: p.zoom + 1 }))}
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
          {clubsInPlan.map((c) => (
            <Chip
              key={c.id}
              size="small"
              label={c.name}
              sx={{ bgcolor: c.color, color: '#fff', '@media print': { printColorAdjust: 'exact' } }}
            />
          ))}
        </Stack>

        {/* Scrollbereich: Im Querformat darf die Grafik in sich scrollen, die Seite selbst nicht. */}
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
                    gridTemplateColumns: `${AXIS}px repeat(${lanes.length}, ${laneSize})`,
                    gridTemplateRows: `40px ${length}px`,
                  }
                : {
                    gridTemplateColumns: `120px ${length}px`,
                    gridTemplateRows: `${AXIS / 1.5}px repeat(${lanes.length}, ${Math.max(40, ppm * 12)}px)`,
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
              sx={{
                position: 'sticky',
                ...(vertical ? { left: 0, gridColumn: 1, gridRow: 2 } : { top: 0, gridColumn: 2, gridRow: 1 }),
                zIndex: 2,
                bgcolor: 'surfaceContainerHigh',
              }}
            >
              {ticks.map((m) => (
                <Typography
                  key={m}
                  variant="caption"
                  color="text.secondary"
                  sx={{
                    position: 'absolute',
                    ...(vertical ? { top: m * ppm - 8, right: 6 } : { left: m * ppm + 4, top: 6 }),
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {timeOf(addMinutes(start, m))}
                </Typography>
              ))}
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
                    const size = Math.max(diffMinutes(m.start, m.end) * ppm, 18);
                    const style: CSSProperties = vertical
                      ? { top: offset, height: size, left: 4, right: 4 }
                      : { left: offset, width: Math.max(size, LANE_MIN / 2), top: 4, bottom: 4 };
                    const dimmed =
                      !!props.highlightTeamId &&
                      m.homeTeamId !== props.highlightTeamId &&
                      m.awayTeamId !== props.highlightTeamId;
                    return <MatchBlock key={m.id} m={m} style={style} dimmed={dimmed} compact={size < 36} />;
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
                    ? { left: AXIS, right: 0, height: 2, top: 40 + nowOffset * ppm }
                    : { top: AXIS / 1.5, bottom: 0, width: 2, left: 120 + nowOffset * ppm }),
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
