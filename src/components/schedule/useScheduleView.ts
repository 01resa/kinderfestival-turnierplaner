import { useMemo } from 'react';
import type { Club, Field, Match } from '../../domain/model';
import { teamNameMap } from '../../domain/teams';
import { t } from '../../i18n';
import { useStore } from '../../state/store';

export interface MatchView extends Match {
  homeName: string;
  awayName: string;
  homeClub: Club | undefined;
  awayClub: Club | undefined;
  field: Field | undefined;
  fieldName: string;
}

/** Aufbereitete Spielplan-Daten für Liste und Grafik. */
export function useScheduleView() {
  const tournament = useStore((s) => s.tournament);
  return useMemo(() => {
    const { clubs, teams, fields, schedule } = tournament;
    const names = teamNameMap(clubs, teams);
    const clubOfTeam = new Map(teams.map((tm) => [tm.id, clubs.find((c) => c.id === tm.clubId)]));
    const matches: MatchView[] = (schedule?.matches ?? []).map((m) => {
      const field = fields.find((f) => f.id === m.fieldId);
      return {
        ...m,
        homeName: names.get(m.homeTeamId) ?? t('schedule.deletedTeam'),
        awayName: names.get(m.awayTeamId) ?? t('schedule.deletedTeam'),
        homeClub: clubOfTeam.get(m.homeTeamId),
        awayClub: clubOfTeam.get(m.awayTeamId),
        field,
        fieldName: field?.name ?? t('schedule.deletedField'),
      };
    });
    const teamName = (id: string) => names.get(id) ?? t('schedule.deletedTeam');
    return { tournament, schedule, matches, teamName };
  }, [tournament]);
}
