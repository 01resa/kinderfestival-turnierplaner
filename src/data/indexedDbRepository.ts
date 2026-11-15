import type { Tournament } from '../domain/model';
import { parseTournament } from './importExport';
import type { TournamentRepository, TournamentSummary } from './repository';

const DB_NAME = 'kinderfestival-turnierplaner';
const DB_VERSION = 1;
const STORE = 'tournaments';

function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Persistenz im Browser via IndexedDB – überlebt Reloads, Abstürze und Offline-Phasen. */
export class IndexedDbTournamentRepository implements TournamentRepository {
  private dbPromise: Promise<IDBDatabase> | null = null;

  constructor(private readonly factory: IDBFactory = indexedDB) {}

  private db(): Promise<IDBDatabase> {
    this.dbPromise ??= new Promise((resolve, reject) => {
      const req = this.factory.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this.dbPromise;
  }

  private async tx(mode: IDBTransactionMode): Promise<IDBObjectStore> {
    return (await this.db()).transaction(STORE, mode).objectStore(STORE);
  }

  async list(): Promise<TournamentSummary[]> {
    const all = await promisify((await this.tx('readonly')).getAll() as IDBRequest<Tournament[]>);
    return all
      .map(({ id, name, updatedAt }) => ({ id, name, updatedAt }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async get(id: string): Promise<Tournament | null> {
    const raw = await promisify((await this.tx('readonly')).get(id));
    if (!raw) return null;
    // Gespeicherte Daten werden wie ein Import validiert (Schutz vor Altständen).
    const parsed = parseTournament(raw);
    return parsed.ok ? parsed.tournament : null;
  }

  async save(tournament: Tournament): Promise<void> {
    await promisify((await this.tx('readwrite')).put(tournament));
  }

  async delete(id: string): Promise<void> {
    await promisify((await this.tx('readwrite')).delete(id));
  }
}
