import { IndexedDbTournamentRepository } from './indexedDbRepository';
import { InMemoryTournamentRepository, type TournamentRepository } from './repository';

export * from './repository';
export * from './importExport';

const LAST_ID_KEY = 'kft:lastTournamentId';

/** Liefert das passende Repository für die Laufzeitumgebung. */
export function createRepository(): TournamentRepository {
  if (typeof indexedDB !== 'undefined') return new IndexedDbTournamentRepository();
  return new InMemoryTournamentRepository();
}

export const lastTournamentId = {
  get(): string | null {
    try {
      return localStorage.getItem(LAST_ID_KEY);
    } catch {
      return null;
    }
  },
  set(id: string) {
    try {
      localStorage.setItem(LAST_ID_KEY, id);
    } catch {
      /* Speicher nicht verfügbar (z. B. privater Modus) – ignorieren */
    }
  },
};
