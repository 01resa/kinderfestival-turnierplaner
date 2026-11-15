import 'fake-indexeddb/auto';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@mui/material/styles';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { InMemoryTournamentRepository } from './data';
import { createTournament } from './domain/factory';
import { setRepository, useStore } from './state/store';
import { theme } from './theme';

beforeAll(() => {
  // jsdom kennt matchMedia nicht (MUI useMediaQuery / Farbschema)
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
});

beforeEach(async () => {
  setRepository(new InMemoryTournamentRepository());
  useStore.setState({ tournament: createTournament(), notice: null, status: 'loading' });
  await useStore.getState().load();
});

function renderApp() {
  return render(
    <ThemeProvider theme={theme}>
      <App />
    </ThemeProvider>,
  );
}

async function addClub(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.type(screen.getByLabelText('Name des Vereins'), name);
  await user.click(screen.getAllByRole('button', { name: 'Verein hinzufügen' })[0]!);
}

describe('App (Integration)', () => {
  it('zeigt einen leeren Zustand mit Call-to-Action', () => {
    renderApp();
    expect(screen.getByText('Noch keine Vereine angelegt')).toBeInTheDocument();
    expect(screen.getByText('Noch kein Spielplan')).toBeInTheDocument();
    // Ohne Teams ist die Berechnung gesperrt
    expect(screen.getByRole('button', { name: 'Spielplan berechnen' })).toBeDisabled();
  });

  it('validiert Vereinsnamen inline', async () => {
    const user = userEvent.setup();
    renderApp();
    await addClub(user, 'FC Musterhausen');
    await user.type(screen.getByLabelText('Name des Vereins'), 'fc musterhausen');
    expect(screen.getByText('Diesen Verein gibt es bereits.')).toBeInTheDocument();
  });

  it('führt durch Vereine → Spielplan inkl. römischer Nummerierung und Derby-Markierung', async () => {
    const user = userEvent.setup();
    renderApp();
    await addClub(user, 'FC Musterhausen');
    await addClub(user, 'SV Beispielstadt');
    await user.click(screen.getByRole('button', { name: 'Weiteres Team für FC Musterhausen melden' }));
    await user.click(screen.getByRole('button', { name: 'Weiteres Team für FC Musterhausen melden' }));
    expect(screen.getByText('FC Musterhausen III')).toBeInTheDocument();
    expect(screen.getByText('SV Beispielstadt')).toBeInTheDocument();

    // 3 Teams eines Vereins + 1 fremdes ⇒ Derbys unvermeidbar, Warnung vorab
    await user.click(screen.getByRole('tab', { name: /Spielplan erzeugen/ }));
    expect(screen.getByText(/FC Musterhausen stellt mehr als die Hälfte der Teams/)).toBeInTheDocument();

    await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'Spielplan berechnen' }));
    expect(await screen.findByText(/Spielplan berechnet: 10 Spiele/)).toBeInTheDocument();
    expect(screen.getByText('Konflikte im Spielplan')).toBeInTheDocument();
    expect(screen.getAllByText('Derby').length).toBeGreaterThan(0);
    expect(screen.getByText('Spielfeld-Übersicht')).toBeInTheDocument();
    const table = screen.getByRole('table');
    // Je Runde eine Gruppe mit abgesetzter Kopfzeile und 2 Spielen; 4 Teams ⇒ niemand spielfrei
    const rounds = within(table).getAllByRole('rowgroup').slice(1);
    expect(rounds).toHaveLength(5);
    rounds.forEach((group, i) => {
      expect(within(group).getByRole('rowheader', { name: new RegExp(`^Runde ${i + 1}\\b`) })).toBeInTheDocument();
      expect(within(group).getAllByRole('row')).toHaveLength(3);
    });
    expect(within(table).queryByText('Spielfrei:')).not.toBeInTheDocument();
  });

  it('zeigt spielfreie Teams in der Fußzeile der jeweiligen Runde', async () => {
    const user = userEvent.setup();
    renderApp();
    await addClub(user, 'FC Musterhausen');
    await addClub(user, 'SV Beispielstadt');
    await addClub(user, 'TSV Vorbild');
    await user.click(screen.getByRole('tab', { name: /Spielplan erzeugen/ }));
    await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'Spielplan berechnen' }));
    await screen.findByText(/Spielplan berechnet/);

    const table = screen.getByRole('table');
    const rounds = within(table).getAllByRole('rowgroup').slice(1);
    expect(rounds).toHaveLength(5);
    for (const group of rounds) {
      // 3 Teams ⇒ pro Runde 1 Spiel und 1 Team spielfrei: Kopf + Spiel + Fußzeile
      const rows = within(group).getAllByRole('row');
      expect(rows).toHaveLength(3);
      expect(rows[2]).toHaveTextContent(/^Spielfrei:\s*(FC Musterhausen|SV Beispielstadt|TSV Vorbild)$/);
    }
  });

  it('macht das Löschen eines Teams rückgängig', async () => {
    const user = userEvent.setup();
    renderApp();
    await addClub(user, 'FC Musterhausen');
    await user.click(screen.getByRole('button', { name: 'Weiteres Team für FC Musterhausen melden' }));
    await user.click(screen.getByRole('button', { name: 'FC Musterhausen II entfernen' }));
    expect(screen.queryByText('FC Musterhausen II')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Rückgängig' }));
    expect(screen.getByText('FC Musterhausen II')).toBeInTheDocument();
  });

  it('fragt vor dem Neuberechnen nach und markiert veraltete Pläne', async () => {
    const user = userEvent.setup();
    renderApp();
    for (const name of ['A', 'B', 'C', 'D']) await addClub(user, name);
    const main = within(screen.getByRole('main'));
    await user.click(screen.getByRole('button', { name: 'Spielplan berechnen' }));
    await screen.findByText(/Spielplan berechnet/);

    act(() => useStore.getState().setConfig({ rounds: 2 }));
    expect(screen.getByText(/Spielplan ist nicht mehr aktuell/)).toBeInTheDocument();

    await user.click(main.getAllByRole('button', { name: 'Spielplan neu berechnen' })[0]!);
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Neu berechnen' }));
    expect(useStore.getState().tournament.schedule?.matches).toHaveLength(4);
    expect(screen.queryByText(/Spielplan ist nicht mehr aktuell/)).not.toBeInTheDocument();
  });

  it('begrenzt Vereine (4), Teams pro Verein (5) und Spielrunden (6)', async () => {
    const user = userEvent.setup();
    renderApp();
    for (const name of ['A', 'B', 'C', 'D']) await addClub(user, name);
    expect(screen.getByText('Höchstens 4 Vereine pro Turnier.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Verein hinzufügen' })[0]).toBeDisabled();
    expect(screen.getByLabelText('Name des Vereins')).toBeDisabled();

    const addTeam = screen.getByRole('button', { name: 'Weiteres Team für A melden' });
    for (let i = 0; i < 4; i++) await user.click(addTeam);
    expect(addTeam).toBeDisabled();
    expect(screen.getByText('Höchstens 5 Teams pro Verein.')).toBeInTheDocument();

    // Auch der Store setzt die Grenzen durch (z. B. bei programmatischem Aufruf).
    act(() => {
      useStore.getState().addClub('E');
      useStore.getState().addTeam(useStore.getState().tournament.clubs[0]!.id);
      useStore.getState().setConfig({ rounds: 12 });
    });
    const { clubs, teams, config } = useStore.getState().tournament;
    expect(clubs).toHaveLength(4);
    expect(teams.filter((x) => x.clubId === clubs[0]!.id)).toHaveLength(5);
    expect(config.rounds).toBe(6);
  });
});
