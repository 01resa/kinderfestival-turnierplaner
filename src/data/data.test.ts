import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createTournament } from '../domain/factory';
import { IndexedDbTournamentRepository } from './indexedDbRepository';
import { exportFileName, jsonExporter, parseTournamentJson } from './importExport';

describe('IndexedDbTournamentRepository', () => {
  it('speichert, lädt, listet und löscht Turniere', async () => {
    const repo = new IndexedDbTournamentRepository();
    const t = createTournament(new Date('2026-11-15T12:00:00'));
    await repo.save(t);
    expect(await repo.get(t.id)).toEqual(t);
    expect((await repo.list()).map((s) => s.id)).toContain(t.id);
    await repo.delete(t.id);
    expect(await repo.get(t.id)).toBeNull();
  });
});

describe('JSON-Import/Export', () => {
  it('ist verlustfrei (Round-Trip)', () => {
    const t = createTournament(new Date('2026-11-15T12:00:00'));
    t.clubs.push({ id: 'c1', name: 'FC Musterhausen', color: '#1565C0' });
    t.teams.push({ id: 't1', clubId: 'c1', order: 0 });
    const parsed = parseTournamentJson(jsonExporter.export(t) as string);
    expect(parsed).toEqual({ ok: true, tournament: t });
  });

  it('lehnt ungültige Dateien mit verständlichen Fehlern ab', () => {
    expect(parseTournamentJson('kein json')).toEqual({ ok: false, errors: ['Die Datei enthält kein gültiges JSON.'] });
    const t = createTournament();
    t.teams.push({ id: 't1', clubId: 'gibt-es-nicht', order: 0 });
    const parsed = parseTournamentJson(JSON.stringify(t));
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.errors[0]).toContain('teams.0.clubId');
  });

  it('erzeugt sprechende Dateinamen', () => {
    const t = createTournament(new Date('2026-11-15T12:00:00'));
    t.name = 'Kinderfestival Süd – Frühjahr';
    expect(exportFileName(t, jsonExporter)).toBe('kinderfestival-sud-fruhjahr-2026-11-21.json');
  });
});
