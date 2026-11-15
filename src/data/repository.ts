/**
 * Abstraktes Repository für Turniere.
 *
 * Die UI spricht ausschließlich mit diesem Interface. Heute steckt
 * IndexedDB dahinter; später kann eine Implementierung gegen eine REST-/
 * WebSocket-API angedockt werden (mehrere Vereine bearbeiten dasselbe
 * Turnier), ohne dass Komponenten angepasst werden müssen.
 */
import type { Tournament } from '../domain/model';

export interface TournamentSummary {
  id: string;
  name: string;
  updatedAt: string;
}

export type Unsubscribe = () => void;

export interface TournamentRepository {
  list(): Promise<TournamentSummary[]>;
  get(id: string): Promise<Tournament | null>;
  save(tournament: Tournament): Promise<void>;
  delete(id: string): Promise<void>;
  /**
   * Optional: Benachrichtigung über Änderungen von außen (anderer Tab,
   * später andere Nutzer). Lokale Implementierungen dürfen es weglassen.
   */
  subscribe?(id: string, onChange: (tournament: Tournament) => void): Unsubscribe;
}

/** Flüchtige Implementierung – für Tests und als Fallback ohne Speicherzugriff. */
export class InMemoryTournamentRepository implements TournamentRepository {
  private readonly store = new Map<string, Tournament>();

  async list(): Promise<TournamentSummary[]> {
    return [...this.store.values()]
      .map(({ id, name, updatedAt }) => ({ id, name, updatedAt }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async get(id: string): Promise<Tournament | null> {
    const t = this.store.get(id);
    return t ? structuredClone(t) : null;
  }

  async save(tournament: Tournament): Promise<void> {
    this.store.set(tournament.id, structuredClone(tournament));
  }

  async delete(id: string): Promise<void> {
    this.store.delete(id);
  }
}
