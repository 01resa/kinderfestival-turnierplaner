/**
 * Anwendungszustand. Komponenten lesen und ändern das Turnier nur über
 * diese Aktionen; die Persistenz läuft über das Repository-Interface.
 */
import { create } from 'zustand';
import { createRepository, lastTournamentId, type TournamentRepository } from '../data';
import { createTournament, newField, newId } from '../domain/factory';
import { LIMITS } from '../domain/limits';
import type { ClubMarker, Field, Tournament, TournamentConfig } from '../domain/model';
import { generateSchedule, scheduleInputKey, type SchedulerInput } from '../domain/scheduler';
import { nextClubColor, renumberClubTeams, teamDisplayName } from '../domain/teams';
import type { MessageKey, MessageParams } from '../i18n';

export interface Notice {
  id: number;
  message: MessageKey;
  params?: MessageParams;
  severity: 'success' | 'info' | 'warning' | 'error';
  /** Vorheriger Zustand für „Rückgängig“. */
  undo?: Tournament;
}

interface AppState {
  status: 'loading' | 'ready';
  tournament: Tournament;
  notice: Notice | null;

  load(): Promise<void>;
  replace(t: Tournament, notice?: Omit<Notice, 'id' | 'undo'>): void;
  undo(): void;
  dismissNotice(): void;
  notify(notice: Omit<Notice, 'id'>): void;

  setName(name: string): void;
  addClub(name: string): string;
  renameClub(id: string, name: string): void;
  setClubColor(id: string, color: string): void;
  /** Setzt das Logo; eine übergebene Farbe (Hauptfarbe des Logos) wird Vereinsfarbe. */
  setClubLogo(id: string, logo: string, color?: string | null): void;
  removeClubLogo(id: string): void;
  setClubMarker(mode: ClubMarker): void;
  removeClub(id: string): void;
  addTeam(clubId: string): void;
  renameTeam(id: string, customName: string): void;
  removeTeam(id: string): void;

  setConfig(patch: Partial<TournamentConfig>): void;
  setFieldCount(count: number): void;
  addField(): void;
  updateField(id: string, patch: Partial<Omit<Field, 'id'>>): void;
  removeField(id: string): void;

  generate(options?: { newVariant?: boolean }): void;
}

let repository: TournamentRepository = createRepository();
let noticeId = 0;

/** Nur für Tests: anderes Repository injizieren. */
export function setRepository(repo: TournamentRepository) {
  repository = repo;
}

/** Eingabe für den Scheduler – Teams in stabiler Reihenfolge (Verein, Nummer). */
export function schedulerInput(t: Tournament): SchedulerInput {
  const clubIndex = new Map(t.clubs.map((c, i) => [c.id, i]));
  const teams = t.teams
    .slice()
    .sort((a, b) => (clubIndex.get(a.clubId) ?? 0) - (clubIndex.get(b.clubId) ?? 0) || a.order - b.order)
    .map(({ id, clubId }) => ({ id, clubId }));
  return { teams, fieldIds: t.fields.map((f) => f.id), config: t.config };
}

export function isScheduleStale(t: Tournament): boolean {
  return t.schedule !== null && t.schedule.inputKey !== scheduleInputKey(schedulerInput(t));
}

export const useStore = create<AppState>()((set, get) => {
  /** Ändert das Turnier; optional mit Undo-Möglichkeit. */
  const mutate = (
    recipe: (t: Tournament) => Tournament,
    undoNotice?: { message: MessageKey; params?: MessageParams },
  ) => {
    const before = get().tournament;
    const after = { ...recipe(before), updatedAt: new Date().toISOString() };
    set({
      tournament: after,
      ...(undoNotice ? { notice: { id: ++noticeId, severity: 'info', ...undoNotice, undo: before } } : {}),
    });
  };

  const nameOf = (t: Tournament, teamId: string) => {
    const team = t.teams.find((x) => x.id === teamId);
    return team ? teamDisplayName(team, t.clubs, t.teams) : '';
  };

  return {
    status: 'loading',
    tournament: createTournament(),
    notice: null,

    async load() {
      try {
        const id = lastTournamentId.get();
        const stored = id ? await repository.get(id) : null;
        const fallback = stored ?? (await repository.list().then((l) => (l[0] ? repository.get(l[0].id) : null)));
        if (fallback) set({ tournament: fallback });
        else await repository.save(get().tournament);
        lastTournamentId.set(get().tournament.id);
      } catch (err) {
        console.error('Turnier konnte nicht geladen werden', err);
      }
      set({ status: 'ready' });
    },

    replace(t, notice) {
      const before = get().tournament;
      set({
        tournament: t,
        notice: notice ? { id: ++noticeId, ...notice, undo: before } : null,
      });
    },

    undo() {
      const snapshot = get().notice?.undo;
      if (!snapshot) return;
      set({
        tournament: { ...snapshot, updatedAt: new Date().toISOString() },
        notice: { id: ++noticeId, severity: 'success', message: 'undo.restored' },
      });
    },

    dismissNotice: () => set({ notice: null }),
    notify: (notice) => set({ notice: { id: ++noticeId, ...notice } }),

    setName: (name) => mutate((t) => ({ ...t, name })),

    addClub(name) {
      if (get().tournament.clubs.length >= LIMITS.maxClubs) return '';
      const id = newId();
      mutate((t) => ({
        ...t,
        clubs: [...t.clubs, { id, name: name.trim(), color: nextClubColor(t.clubs) }],
        teams: [...t.teams, { id: newId(), clubId: id, order: 0 }],
      }));
      return id;
    },

    renameClub: (id, name) =>
      mutate((t) => ({ ...t, clubs: t.clubs.map((c) => (c.id === id ? { ...c, name } : c)) })),

    setClubColor: (id, color) =>
      mutate((t) => ({ ...t, clubs: t.clubs.map((c) => (c.id === id ? { ...c, color } : c)) })),

    setClubLogo(id, logo, color) {
      const club = get().tournament.clubs.find((c) => c.id === id);
      if (!club) return;
      // Mit Rückgängig: Das Logo ersetzt ein vorheriges Logo und die Vereinsfarbe.
      mutate(
        (t) => ({
          ...t,
          clubs: t.clubs.map((c) => (c.id === id ? { ...c, logo, ...(color ? { color } : {}) } : c)),
        }),
        { message: 'clubs.logo.set', params: { name: club.name } },
      );
    },

    removeClubLogo(id) {
      const club = get().tournament.clubs.find((c) => c.id === id);
      if (!club?.logo) return;
      mutate(
        (t) => ({
          ...t,
          clubs: t.clubs.map((c) => {
            if (c.id !== id) return c;
            const { logo: _logo, ...rest } = c;
            return rest;
          }),
        }),
        { message: 'undo.logoRemoved', params: { name: club.name } },
      );
    },

    setClubMarker: (clubMarker) => mutate((t) => ({ ...t, display: { ...t.display, clubMarker } })),

    removeClub(id) {
      const club = get().tournament.clubs.find((c) => c.id === id);
      mutate(
        (t) => ({ ...t, clubs: t.clubs.filter((c) => c.id !== id), teams: t.teams.filter((x) => x.clubId !== id) }),
        { message: 'undo.clubRemoved', params: { name: club?.name ?? '' } },
      );
    },

    addTeam(clubId) {
      const order = get().tournament.teams.filter((x) => x.clubId === clubId).length;
      if (order >= LIMITS.maxTeamsPerClub) return;
      mutate((t) => ({ ...t, teams: [...t.teams, { id: newId(), clubId, order }] }));
    },

    renameTeam: (id, customName) =>
      mutate((t) => ({
        ...t,
        teams: t.teams.map((x) => {
          if (x.id !== id) return x;
          const { customName: _old, ...rest } = x;
          return customName.trim() ? { ...rest, customName: customName.trim() } : rest;
        }),
      })),

    removeTeam(id) {
      const t0 = get().tournament;
      const team = t0.teams.find((x) => x.id === id);
      if (!team) return;
      mutate(
        (t) => ({ ...t, teams: renumberClubTeams(t.teams.filter((x) => x.id !== id), team.clubId) }),
        { message: 'undo.teamRemoved', params: { name: nameOf(t0, id) } },
      );
    },

    setConfig: (patch) =>
      mutate((t) => {
        const config = { ...t.config, ...patch };
        if (patch.rounds !== undefined) config.rounds = Math.min(Math.max(1, patch.rounds), LIMITS.maxRounds);
        return { ...t, config };
      }),

    setFieldCount(count) {
      const current = get().tournament.fields.length;
      if (count === current || count < 1) return;
      if (count > current) {
        mutate((t) => ({
          ...t,
          fields: [...t.fields, ...Array.from({ length: count - current }, (_, i) => newField(current + i))],
        }));
      } else {
        const removed = get().tournament.fields.slice(count);
        mutate((t) => ({ ...t, fields: t.fields.slice(0, count) }), {
          message: 'undo.fieldRemoved',
          params: { name: removed.map((f) => f.name).join(', ') },
        });
      }
    },

    addField: () => mutate((t) => ({ ...t, fields: [...t.fields, newField(t.fields.length)] })),

    updateField: (id, patch) =>
      mutate((t) => ({ ...t, fields: t.fields.map((f) => (f.id === id ? { ...f, ...patch } : f)) })),

    removeField(id) {
      const t0 = get().tournament;
      if (t0.fields.length <= 1) return;
      const field = t0.fields.find((f) => f.id === id);
      mutate((t) => ({ ...t, fields: t.fields.filter((f) => f.id !== id) }), {
        message: 'undo.fieldRemoved',
        params: { name: field?.name ?? '' },
      });
    },

    generate(options) {
      const t0 = get().tournament;
      const config = options?.newVariant
        ? { ...t0.config, seed: (t0.config.seed % 2_000_000_000) + 1 }
        : t0.config;
      const base = { ...t0, config };
      const result = generateSchedule(schedulerInput(base));
      const schedule = { ...result, generatedAt: new Date().toISOString() };
      if (t0.schedule) {
        mutate(() => ({ ...base, schedule }), { message: 'undo.regenerated' });
      } else {
        mutate(() => ({ ...base, schedule }));
        get().notify({ severity: 'success', message: 'generate.done', params: { matches: result.matches.length } });
      }
    },
  };
});

// --- Persistenz -------------------------------------------------------------
// Änderungen werden entprellt gespeichert und beim Verlassen der Seite sofort
// geschrieben, damit Reload oder Absturz keine Daten kosten.

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let pending: Tournament | null = null;

async function flush() {
  clearTimeout(saveTimer);
  const t = pending;
  pending = null;
  if (!t) return;
  try {
    await repository.save(t);
    lastTournamentId.set(t.id);
  } catch (err) {
    console.error('Speichern fehlgeschlagen', err);
  }
}

export function startPersistence() {
  const unsubscribe = useStore.subscribe((state, prev) => {
    if (state.status !== 'ready' || state.tournament === prev.tournament) return;
    pending = state.tournament;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 300);
  });
  const onHide = () => void flush();
  window.addEventListener('pagehide', onHide);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush();
  });
  return unsubscribe;
}
