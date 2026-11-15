import { useMemo } from 'react';
import { create } from 'zustand';
import { analyzeFeasibility, type FeasibilityIssue } from '../../domain/scheduler';
import { t } from '../../i18n';
import { schedulerInput, useStore } from '../../state/store';
import { ConfirmDialog } from '../common';

const useConfirm = create<{ pending: { newVariant: boolean } | null }>(() => ({ pending: null }));

/** Konflikt-Analyse des aktuellen Turniers (für Hinweise und Button-Zustand). */
export function useFeasibility(): FeasibilityIssue[] {
  const tournament = useStore((s) => s.tournament);
  return useMemo(() => {
    const input = schedulerInput(tournament);
    return analyzeFeasibility(input.teams, tournament.config.rounds, tournament.fields.length);
  }, [tournament]);
}

export function issueText(issue: FeasibilityIssue, clubName: (id: string) => string): string {
  const params: Record<string, string | number> = { ...issue.params };
  if ('clubId' in issue.params) params.club = clubName(issue.params.clubId);
  return t(`issue.${issue.code}`, params);
}

/**
 * Startet die Berechnung. Existiert bereits ein Plan, wird vorher bestätigt;
 * danach ist die Aktion per „Rückgängig“ umkehrbar.
 */
export function useGenerate() {
  const hasSchedule = useStore((s) => s.tournament.schedule !== null);
  const generate = useStore((s) => s.generate);
  const blocked = useFeasibility().some((i) => i.severity === 'error');

  const request = (newVariant = false) => {
    if (blocked) {
      useStore.getState().notify({ severity: 'warning', message: 'generate.blocked' });
      return;
    }
    if (hasSchedule) useConfirm.setState({ pending: { newVariant } });
    else generate({ newVariant });
  };
  return { request, blocked, hasSchedule };
}

export function GenerateConfirmDialog() {
  const pending = useConfirm((s) => s.pending);
  const generate = useStore((s) => s.generate);
  return (
    <ConfirmDialog
      open={!!pending}
      title={t('generate.confirm.title')}
      text={t('generate.confirm.text')}
      confirmLabel={t('generate.confirm.ok')}
      onConfirm={() => generate({ newVariant: pending?.newVariant })}
      onClose={() => useConfirm.setState({ pending: null })}
    />
  );
}
