import { Fragment, forwardRef } from 'react';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined';
import EventNoteIcon from '@mui/icons-material/EventNote';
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
import { teamDisplayName } from '../../domain/teams';
import { timeOf } from '../../domain/time';
import { formatDateTime, t } from '../../i18n';
import { isScheduleStale } from '../../state/store';
import { EmptyState, SectionTitle } from '../common';
import { useGenerate } from '../settings/useGenerate';
import { MatchFlags } from './MatchFlags';
import { useScheduleView } from './useScheduleView';

function ClubDot(props: { color?: string }) {
  return (
    <Box
      component="span"
      aria-hidden
      sx={{
        display: 'inline-block',
        width: 10,
        height: 10,
        borderRadius: '50%',
        bgcolor: props.color ?? 'text.disabled',
        mr: 0.75,
        flexShrink: 0,
      }}
    />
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
    const stale = isScheduleStale(tournament);

    const bySlot = new Map<number, typeof matches>();
    for (const m of matches) bySlot.set(m.slot, [...(bySlot.get(m.slot) ?? []), m]);
    const byesByRound = new Map<number, string[]>();
    for (const b of schedule?.byes ?? []) byesByRound.set(b.round, [...(byesByRound.get(b.round) ?? []), teamName(b.teamId)]);
    const involves = (m: (typeof matches)[number]) =>
      !props.highlightTeamId || m.homeTeamId === props.highlightTeamId || m.awayTeamId === props.highlightTeamId;

    return (
      <Card component="section" aria-labelledby="schedule-heading" id="schedule" tabIndex={-1} ref={ref}>
        <CardContent>
          <SectionTitle
            id="schedule-heading"
            icon={<EventNoteIcon />}
            actions={schedule && <TeamFilter value={props.highlightTeamId} onChange={props.onHighlight} />}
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
                    <TableCell sx={{ width: { xs: 36, sm: 64 }, px: 1 }}>
                      <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                        {t('schedule.round')}
                      </Box>
                      <Box component="abbr" title={t('schedule.round')} sx={{ display: { sm: 'none' }, textDecoration: 'none' }}>
                        Rd.
                      </Box>
                    </TableCell>
                    <TableCell sx={{ width: { xs: 72, sm: 120 }, px: 1 }}>{t('schedule.field')}</TableCell>
                    <TableCell sx={{ px: 1 }}>{t('schedule.match')}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {[...bySlot.entries()].map(([slot, games]) => (
                    <Fragment key={slot}>
                      {games.map((m, i) => {
                        const active = involves(m);
                        return (
                          <TableRow
                            key={m.id}
                            selected={!!props.highlightTeamId && active}
                            sx={{
                              opacity: active ? 1 : 0.45,
                              '& td': { borderBottomStyle: i === games.length - 1 ? 'solid' : 'dashed', px: 1, verticalAlign: 'top' },
                              ...(m.derby || m.meeting > 1 ? { bgcolor: 'action.hover' } : {}),
                            }}
                          >
                            <TableCell sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: i === 0 ? 500 : 400 }}>
                              {i === 0 ? timeOf(m.start) : <Box component="span" sx={{ color: 'text.secondary' }}>{timeOf(m.start)}</Box>}
                            </TableCell>
                            <TableCell>{m.round}</TableCell>
                            <TableCell sx={{ overflowWrap: 'anywhere' }}>{m.fieldName}</TableCell>
                            <TableCell>
                              <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: { md: 1 }, flexWrap: 'wrap' }}>
                                <Box sx={{ display: 'flex', alignItems: 'center', minWidth: 0, overflowWrap: 'anywhere' }}>
                                  <ClubDot color={m.homeClub?.color} />
                                  {m.homeName}
                                </Box>
                                <Box component="span" sx={{ color: 'text.secondary', fontSize: '0.75rem', pl: { xs: 2.25, md: 0 } }}>
                                  {t('schedule.vs')}
                                </Box>
                                <Box sx={{ display: 'flex', alignItems: 'center', minWidth: 0, overflowWrap: 'anywhere' }}>
                                  <ClubDot color={m.awayClub?.color} />
                                  {m.awayName}
                                </Box>
                              </Box>
                              <MatchFlags derby={m.derby} meeting={m.meeting} />
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </Fragment>
                  ))}
                </TableBody>
              </Table>

              {byesByRound.size > 0 && (
                <Box component="ul" sx={{ mt: 2, mb: 0, pl: 2.5, color: 'text.secondary' }}>
                  {[...byesByRound.entries()].map(([round, names]) => (
                    <li key={round}>
                      <Typography variant="body2">
                        {t('schedule.roundN', { n: round })} – {t('schedule.bye', { teams: names.join(', ') })}
                      </Typography>
                    </li>
                  ))}
                </Box>
              )}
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
