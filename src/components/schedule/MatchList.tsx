import { forwardRef } from 'react';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined';
import EventNoteIcon from '@mui/icons-material/EventNote';
import EventBusyIcon from '@mui/icons-material/EventBusyOutlined';
import RepeatIcon from '@mui/icons-material/Repeat';
import ScheduleIcon from '@mui/icons-material/Schedule';
import SportsSoccerIcon from '@mui/icons-material/SportsSoccer';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type { Bye } from '../../domain/model';
import { teamDisplayName } from '../../domain/teams';
import { timeOf } from '../../domain/time';
import { formatDateTime, t } from '../../i18n';
import { isScheduleStale } from '../../state/store';
import type { ClubMarker as ClubMarkerMode } from '../../domain/model';
import { ClubMarker, ClubMarkerToggle, useClubMarkerMode } from '../ClubMarker';
import { EmptyState, SectionTitle } from '../common';
import { useGenerate } from '../settings/useGenerate';
import { MatchFlags } from './MatchFlags';
import { useScheduleView, type MatchView } from './useScheduleView';

interface RoundGroup {
  round: number;
  games: MatchView[];
  byeTeamIds: string[];
}

/** Gruppiert die (nach Zeitfenster sortierten) Spiele nach Spielrunde. */
function groupByRound(matches: readonly MatchView[], byes: readonly Bye[]): RoundGroup[] {
  const groups = new Map<number, RoundGroup>();
  const group = (round: number) => {
    let g = groups.get(round);
    if (!g) groups.set(round, (g = { round, games: [], byeTeamIds: [] }));
    return g;
  };
  for (const m of matches) group(m.round).games.push(m);
  for (const b of byes) group(b.round).byeTeamIds.push(b.teamId);
  return [...groups.values()].sort((a, b) => a.round - b.round);
}

/** Abgesetzte Kopfzeile einer Spielrunde mit Zeitraum. */
function RoundHeader(props: { round: number; games: MatchView[] }) {
  const from = props.games.reduce<string | null>((min, m) => (min === null || m.start < min ? m.start : min), null);
  const to = props.games.reduce<string | null>((max, m) => (max === null || m.end > max ? m.end : max), null);
  return (
    <TableRow className="round-header">
      <TableCell
        component="th"
        scope="rowgroup"
        colSpan={3}
        sx={{
          px: 1.5,
          py: 1,
          bgcolor: 'surfaceContainerHigh',
          borderTop: '2px solid',
          borderTopColor: 'primary.main',
          borderBottomColor: 'outlineVariant',
          printColorAdjust: 'exact',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
          <Typography component="span" variant="subtitle2" sx={{ fontWeight: 700, color: 'primary.main' }}>
            {t('schedule.roundN', { n: props.round })}
          </Typography>
          {from && to && (
            <Typography component="span" variant="body2" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
              {t('schedule.roundTime', { from: timeOf(from), to: timeOf(to) })}
            </Typography>
          )}
        </Box>
      </TableCell>
    </TableRow>
  );
}

/** Abgesetzte Fußzeile einer Spielrunde: Teams mit spielfrei. */
function RoundFooter(props: { teams: Array<{ id: string; name: string }>; highlightTeamId: string }) {
  return (
    <TableRow className="round-footer">
      <TableCell
        colSpan={3}
        sx={{
          px: 1.5,
          py: 0.75,
          bgcolor: 'surfaceContainer',
          color: 'text.secondary',
          borderBottom: '1px solid',
          borderBottomColor: 'outlineVariant',
          printColorAdjust: 'exact',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
          <EventBusyIcon fontSize="small" aria-hidden />
          <Typography component="span" variant="body2" sx={{ fontStyle: 'italic' }}>
            {t('schedule.byeLabel')}
          </Typography>
          {props.teams.map((team, i) => (
            <Typography
              key={team.id}
              component="span"
              variant="body2"
              sx={team.id === props.highlightTeamId ? { fontWeight: 700, color: 'text.primary' } : undefined}
            >
              {team.name}
              {i < props.teams.length - 1 ? ',' : ''}
            </Typography>
          ))}
        </Box>
      </TableCell>
    </TableRow>
  );
}

function MatchRow(props: {
  match: MatchView;
  firstOfSlot: boolean;
  lastOfSlot: boolean;
  active: boolean;
  highlighted: boolean;
  marker: ClubMarkerMode;
}) {
  const m = props.match;
  return (
    <TableRow
      selected={props.highlighted}
      sx={{
        opacity: props.active ? 1 : 0.45,
        '& td': { borderBottomStyle: props.lastOfSlot ? 'solid' : 'dashed', px: 1, verticalAlign: 'top' },
        ...(m.derby || m.meeting > 1 ? { bgcolor: 'action.hover' } : {}),
      }}
    >
      <TableCell sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: props.firstOfSlot ? 500 : 400 }}>
        {props.firstOfSlot ? timeOf(m.start) : <Box component="span" sx={{ color: 'text.secondary' }}>{timeOf(m.start)}</Box>}
      </TableCell>
      <TableCell sx={{ overflowWrap: 'anywhere' }}>{m.fieldName}</TableCell>
      <TableCell>
        {/* Heimteam links, „gegen“ mittig, Gastteam rechts */}
        <Box
          className="match-pairing"
          sx={{
            display: 'grid',
            // Am Handy untereinander (Ausrichtung bleibt links/mittig/rechts), sonst nebeneinander.
            gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) auto minmax(0, 1fr)' },
            alignItems: 'center',
            columnGap: 1,
            rowGap: 0.25,
            // Umbruch zwischen Wörtern; nur ein Wort, das allein nicht passt, wird geteilt.
            // Die Namen haben dafür `min-width: 0`, sonst würden sie die Spalte sprengen.
            '& > *': { overflowWrap: 'break-word' },
          }}
        >
          <Box
            data-testid="match-home"
            sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}
          >
            <ClubMarker club={m.homeClub} mode={props.marker} />
            <Box component="span" sx={{ minWidth: 0 }}>
              {m.homeName}
            </Box>
          </Box>
          <Box component="span" sx={{ color: 'text.secondary', fontSize: '0.75rem', textAlign: 'center' }}>
            {t('schedule.vs')}
          </Box>
          <Box
            data-testid="match-away"
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 0.75,
              minWidth: 0,
              textAlign: 'right',
            }}
          >
            <Box component="span" sx={{ minWidth: 0 }}>
              {m.awayName}
            </Box>
            <ClubMarker club={m.awayClub} mode={props.marker} />
          </Box>
        </Box>
        <MatchFlags derby={m.derby} meeting={m.meeting} />
      </TableCell>
    </TableRow>
  );
}

function ScheduleSummary() {
  const { schedule, tournament, teamName } = useScheduleView();
  if (!schedule) return null;
  const s = schedule.summary;
  const unequal = schedule.stats.filter((x) => x.games !== s.maxGames);
  const hasConflicts = s.derbies > 0 || s.repeats > 0 || s.minGames !== s.maxGames;

  return (
    <Stack spacing={1.5} sx={{ mb: 2 }}>
      <Typography variant="body2" color="text.secondary">
        {formatDateTime(tournament.config.start)}
      </Typography>
      <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1 }}>
        <Chip icon={<SportsSoccerIcon />} label={t('schedule.summary.matches', { n: schedule.matches.length })} />
        {s.end && <Chip icon={<ScheduleIcon />} label={t('schedule.summary.end', { time: timeOf(s.end) })} />}
        <Chip
          label={
            s.minGames === s.maxGames
              ? t('schedule.summary.gamesEqual', { n: s.maxGames })
              : t('schedule.summary.games', { min: s.minGames, max: s.maxGames })
          }
          color={s.minGames === s.maxGames ? 'default' : 'info'}
          variant={s.minGames === s.maxGames ? 'filled' : 'outlined'}
        />
        {s.derbies > 0 && (
          <Chip icon={<WarningAmberIcon />} color="warning" label={t('schedule.summary.derbies', { n: s.derbies })} />
        )}
        {s.repeats > 0 && (
          <Chip
            icon={<RepeatIcon />}
            color="error"
            variant="outlined"
            label={t('schedule.summary.repeats', { n: s.repeats })}
          />
        )}
        {!hasConflicts && (
          <Chip icon={<CheckCircleIcon />} color="success" variant="outlined" label={t('schedule.summary.noConflicts')} />
        )}
      </Stack>
      {hasConflicts && (
        <Alert severity="warning" variant="outlined">
          <AlertTitle>{t('schedule.conflicts.title')}</AlertTitle>
          <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
            {s.derbies > 0 && <li>{t('schedule.conflicts.derbies', { n: s.derbies })}</li>}
            {s.repeats > 0 && <li>{t('schedule.conflicts.repeats', { n: s.repeats })}</li>}
            {s.minGames !== s.maxGames && (
              <li>
                {t('schedule.conflicts.unequal', {
                  teams: unequal.map((x) => t('schedule.conflicts.teamGames', { team: teamName(x.teamId), n: x.games })).join(', '),
                })}
              </li>
            )}
          </Box>
        </Alert>
      )}
    </Stack>
  );
}

export function TeamFilter(props: { value: string; onChange: (id: string) => void }) {
  const { tournament } = useScheduleView();
  return (
    <TextField
      select
      size="small"
      label={t('schedule.filter')}
      value={props.value}
      onChange={(e) => props.onChange(e.target.value)}
      sx={{ minWidth: 200, maxWidth: { sm: 280 } }}
      className="no-print"
    >
      <MenuItem value="">{t('schedule.filter.all')}</MenuItem>
      {tournament.teams.map((team) => (
        <MenuItem key={team.id} value={team.id}>
          {teamDisplayName(team, tournament.clubs, tournament.teams)}
        </MenuItem>
      ))}
    </TextField>
  );
}

/** Mitte: tabellarische Übersicht aller Begegnungen. */
export const MatchList = forwardRef<HTMLDivElement, { highlightTeamId: string; onHighlight: (id: string) => void }>(
  function MatchList(props, ref) {
    const { schedule, matches, tournament, teamName } = useScheduleView();
    const { request } = useGenerate();
    const { mode: marker } = useClubMarkerMode();
    const stale = isScheduleStale(tournament);

    const rounds = groupByRound(matches, schedule?.byes ?? []);
    const involves = (m: MatchView) =>
      !props.highlightTeamId || m.homeTeamId === props.highlightTeamId || m.awayTeamId === props.highlightTeamId;

    return (
      <Card component="section" aria-labelledby="schedule-heading" id="schedule" tabIndex={-1} ref={ref}>
        <CardContent>
          <SectionTitle
            id="schedule-heading"
            icon={<EventNoteIcon />}
            actions={
              schedule && (
                <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
                  <ClubMarkerToggle />
                  <TeamFilter value={props.highlightTeamId} onChange={props.onHighlight} />
                </Stack>
              )
            }
          >
            {t('schedule.title')}
            <Typography component="span" className="print-only" sx={{ display: 'none' }}>
              {' – '}
              {tournament.name}
            </Typography>
          </SectionTitle>

          {stale && (
            <Alert
              severity="info"
              sx={{ mb: 2 }}
              className="no-print"
              action={
                <Button color="inherit" size="small" startIcon={<AutorenewIcon />} onClick={() => request()}>
                  {t('generate.recompute')}
                </Button>
              }
            >
              {t('schedule.stale')}
            </Alert>
          )}

          {!schedule ? (
            <EmptyState icon={<SportsSoccerIcon />} title={t('schedule.empty.title')} text={t('schedule.empty.text')} />
          ) : (
            <>
              <ScheduleSummary />
              <Table size="small" aria-labelledby="schedule-heading" sx={{ tableLayout: 'fixed', width: '100%' }}>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ width: { xs: 52, sm: 72 }, px: 1 }}>{t('schedule.time')}</TableCell>
                    <TableCell sx={{ width: { xs: 72, sm: 120 }, px: 1 }}>{t('schedule.field')}</TableCell>
                    <TableCell sx={{ px: 1 }}>{t('schedule.match')}</TableCell>
                  </TableRow>
                </TableHead>
                {rounds.map(({ round, games, byeTeamIds }) => (
                  <TableBody key={round} className="schedule-round" data-testid={`round-${round}`}>
                    <RoundHeader round={round} games={games} />
                    {games.map((m, i) => (
                      <MatchRow
                        key={m.id}
                        match={m}
                        firstOfSlot={i === 0 || games[i - 1]!.slot !== m.slot}
                        lastOfSlot={i === games.length - 1 || games[i + 1]!.slot !== m.slot}
                        active={involves(m)}
                        highlighted={!!props.highlightTeamId && involves(m)}
                        marker={marker}
                      />
                    ))}
                    {byeTeamIds.length > 0 && (
                      <RoundFooter
                        teams={byeTeamIds.map((id) => ({ id, name: teamName(id) }))}
                        highlightTeamId={props.highlightTeamId}
                      />
                    )}
                  </TableBody>
                ))}
              </Table>

              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
                {t('schedule.printedAt', { date: new Date(schedule.generatedAt).toLocaleString('de-DE') })}
              </Typography>
            </>
          )}
        </CardContent>
      </Card>
    );
  },
);
