import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createTournament } from '../domain/factory';
import { LOGO_MAX_LENGTH } from '../domain/model';
import { isScheduleStale, useStore } from '../state/store';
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

const LOGO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('Vereinslogo und Darstellung', () => {
  it('übersteht Export und Import verlustfrei', () => {
    const t = createTournament(new Date('2026-11-15T12:00:00'));
    t.clubs.push({ id: 'c1', name: 'FC Musterhausen', color: '#1565C0', logo: LOGO });
    t.display = { clubMarker: 'logo' };
    const parsed = parseTournamentJson(jsonExporter.export(t) as string);
    expect(parsed).toEqual({ ok: true, tournament: t });
  });

  it('lädt ältere Turniere ohne Logo und Darstellung', () => {
    const t = createTournament(new Date('2026-11-15T12:00:00'));
    t.clubs.push({ id: 'c1', name: 'FC Musterhausen', color: '#1565C0' });
    const parsed = parseTournamentJson(JSON.stringify(t));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.tournament.display).toBeUndefined();
      expect(parsed.tournament.clubs[0]!.logo).toBeUndefined();
    }
  });

  it.each([
    ['falscher Bildtyp', 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='],
    ['keine Data-URL', 'https://example.org/logo.png'],
    ['zu groß', `data:image/png;base64,${'A'.repeat(LOGO_MAX_LENGTH)}`],
  ])('lehnt ungültige Logos ab (%s)', (_, logo) => {
    const t = createTournament();
    t.clubs.push({ id: 'c1', name: 'FC Musterhausen', color: '#1565C0', logo });
    const parsed = parseTournamentJson(JSON.stringify(t));
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.errors[0]).toContain('clubs.0.logo');
  });

  it('lehnt eine unbekannte Kennzeichnung ab', () => {
    const t = { ...createTournament(), display: { clubMarker: 'wappen' } };
    expect(parseTournamentJson(JSON.stringify(t)).ok).toBe(false);
  });

  it('macht den Spielplan durch Logo, Farbe oder Darstellung nicht veraltet', () => {
    useStore.setState({ tournament: createTournament(new Date('2026-11-15T12:00:00')), notice: null });
    const s = useStore.getState();
    const a = s.addClub('FC A');
    const b = s.addClub('SV B');
    s.generate();
    expect(useStore.getState().tournament.schedule).not.toBeNull();

    s.setClubLogo(a, LOGO, '#FFD700');
    s.setClubColor(b, '#000000');
    s.setClubMarker('logo');
    const t = useStore.getState().tournament;
    expect(t.clubs.find((c) => c.id === a)).toMatchObject({ logo: LOGO, color: '#FFD700' });
    expect(t.display).toEqual({ clubMarker: 'logo' });
    expect(isScheduleStale(t)).toBe(false);
  });

  it('übernimmt beim Logo die Farbe nur, wenn eine erkannt wurde', () => {
    useStore.setState({ tournament: createTournament(), notice: null });
    const s = useStore.getState();
    const a = s.addClub('FC A');
    const before = useStore.getState().tournament.clubs[0]!.color;
    s.setClubLogo(a, LOGO, null);
    expect(useStore.getState().tournament.clubs[0]).toMatchObject({ logo: LOGO, color: before });
  });

  it('setzt ein Logo mit Rückgängig – alte Farbe und altes Logo kommen zurück', () => {
    useStore.setState({ tournament: createTournament(), notice: null });
    const s = useStore.getState();
    const a = s.addClub('FC A');
    s.setClubColor(a, '#123456');
    s.setClubLogo(a, LOGO, '#FFD700');
    const other = LOGO.replace('iVBOR', 'iVBOS');
    s.setClubLogo(a, other, '#000000');
    expect(useStore.getState().tournament.clubs[0]).toMatchObject({ logo: other, color: '#000000' });
    expect(useStore.getState().notice).toMatchObject({ message: 'clubs.logo.set', params: { name: 'FC A' } });

    useStore.getState().undo();
    expect(useStore.getState().tournament.clubs[0]).toMatchObject({ logo: LOGO, color: '#FFD700' });

    // Erste Übernahme rückgängig ⇒ eigene Farbe, kein Logo
    useStore.setState({ tournament: createTournament(), notice: null });
    const b = useStore.getState().addClub('FC B');
    useStore.getState().setClubColor(b, '#123456');
    useStore.getState().setClubLogo(b, LOGO, '#FFD700');
    useStore.getState().undo();
    const club = useStore.getState().tournament.clubs[0]!;
    expect(club.color).toBe('#123456');
    expect(club.logo).toBeUndefined();
  });

  it('entfernt ein Logo mit Rückgängig-Möglichkeit', () => {
    useStore.setState({ tournament: createTournament(), notice: null });
    const s = useStore.getState();
    const a = s.addClub('FC A');
    s.setClubLogo(a, LOGO);
    s.removeClubLogo(a);
    expect(useStore.getState().tournament.clubs[0]!.logo).toBeUndefined();
    expect(useStore.getState().notice).toMatchObject({ message: 'undo.logoRemoved', params: { name: 'FC A' } });
    useStore.getState().undo();
    expect(useStore.getState().tournament.clubs[0]!.logo).toBe(LOGO);
  });
});
