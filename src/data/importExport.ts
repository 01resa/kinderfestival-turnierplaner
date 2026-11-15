/**
 * Import/Export von Turnieren.
 *
 * Exporter sind über eine Registry erweiterbar: Ein CSV- oder iCal-Export
 * (Spieltermine in den Kalender!) muss nur `TournamentExporter`
 * implementieren und in `exporters` eingetragen werden.
 */
import { SCHEMA_VERSION, tournamentSchema, type Tournament } from '../domain/model';

export interface TournamentExporter {
  id: string;
  /** i18n-Schlüssel für die Beschriftung im Menü. */
  labelKey: string;
  mimeType: string;
  fileExtension: string;
  export(tournament: Tournament): string | Blob;
}

export const jsonExporter: TournamentExporter = {
  id: 'json',
  labelKey: 'export.json',
  mimeType: 'application/json',
  fileExtension: 'json',
  export: (t) => JSON.stringify(t, null, 2),
};

export const exporters: readonly TournamentExporter[] = [jsonExporter];

export function exportFileName(tournament: Tournament, exporter: TournamentExporter): string {
  const date = tournament.config.start.slice(0, 10);
  const slug = tournament.name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug || 'turnier'}-${date}.${exporter.fileExtension}`;
}

export type ParseResult = { ok: true; tournament: Tournament } | { ok: false; errors: string[] };

/**
 * Migrationen älterer Schema-Versionen. Schlüssel = Ausgangsversion.
 * Beispiel für später: `1: (raw) => ({ ...raw, schemaVersion: 2, neuesFeld: … })`.
 */
const migrations: Record<number, (raw: Record<string, unknown>) => Record<string, unknown>> = {};

function migrate(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null) return raw;
  let current = raw as Record<string, unknown>;
  let version = Number(current.schemaVersion);
  while (version < SCHEMA_VERSION && migrations[version]) {
    current = migrations[version]!(current);
    version = Number(current.schemaVersion);
  }
  return current;
}

/** Validiert beliebige Daten gegen das Turnier-Schema (inkl. Migration). */
export function parseTournament(raw: unknown): ParseResult {
  const result = tournamentSchema.safeParse(migrate(raw));
  if (result.success) return { ok: true, tournament: result.data };
  return {
    ok: false,
    errors: result.error.issues.slice(0, 10).map((i) => `${i.path.join('.') || '(Wurzel)'}: ${i.message}`),
  };
}

export function parseTournamentJson(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['Die Datei enthält kein gültiges JSON.'] };
  }
  return parseTournament(raw);
}
