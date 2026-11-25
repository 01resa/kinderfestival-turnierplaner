import 'fake-indexeddb/auto';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@mui/material/styles';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { processLogo } from './components/logo';
import { InMemoryTournamentRepository } from './data';
import { createTournament } from './domain/factory';
import { setRepository, useStore } from './state/store';
import { theme } from './theme';

const LOGO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

// jsdom hat kein Canvas: Die Bildverarbeitung wird ersetzt, der Rest bleibt echt.
vi.mock('./components/logo', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./components/logo')>()),
  processLogo: vi.fn(async () => ({ dataUrl: LOGO, color: '#FFD700' })),
}));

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

  it('setzt eine eigene Vereinsfarbe per Farbcode und meldet ungültige Codes', async () => {
    const user = userEvent.setup();
    renderApp();
    await addClub(user, 'FC Musterhausen');
    await user.click(screen.getByRole('button', { name: 'Vereinsfarbe für FC Musterhausen' }));
    const menu = await screen.findByRole('menu', { name: 'Farbpalette' });
    expect(within(menu).getAllByRole('menuitem')).toHaveLength(24);

    const code = within(screen.getByRole('presentation')).getByLabelText('Farbcode');
    await user.clear(code);
    await user.type(code, 'xyz');
    expect(screen.getByText('Bitte einen Farbcode wie #FFD700 eingeben.')).toBeInTheDocument();
    await user.clear(code);
    await user.type(code, '#ffd700{Enter}');
    expect(useStore.getState().tournament.clubs[0]!.color).toBe('#FFD700');
  });

  it('übernimmt ein eingefügtes Logo samt Hauptfarbe und zeigt es im Logo-Modus', async () => {
    const user = userEvent.setup();
    renderApp();
    await addClub(user, 'FC Musterhausen');
    await addClub(user, 'SV Beispielstadt');
    await user.click(screen.getByRole('button', { name: 'Logo für FC Musterhausen' }));
    const dialog = await screen.findByRole('dialog', { name: /Vereinslogo/ });
    const file = new File(['x'], 'logo.png', { type: 'image/png' });
    fireEvent.paste(within(dialog).getByRole('group', { name: 'Bild hier einfügen (Strg+V)' }), {
      clipboardData: { items: [{ kind: 'file', type: 'image/png', getAsFile: () => file }], files: [file] },
    });
    expect(await screen.findByText('Logo für FC Musterhausen übernommen.')).toBeInTheDocument();
    expect(useStore.getState().tournament.clubs[0]).toMatchObject({ logo: LOGO, color: '#FFD700' });
    expect(within(dialog).getByRole('img', { name: 'Logo für FC Musterhausen' })).toHaveAttribute('src', LOGO);
    await user.click(within(dialog).getByRole('button', { name: 'Fertig' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Spielplan berechnen' }));
    await screen.findByText(/Spielplan berechnet/);

    // Farbmodus: nur Farbpunkte; der Plan bleibt aktuell.
    expect(screen.queryByText(/Spielplan ist nicht mehr aktuell/)).not.toBeInTheDocument();
    const table = screen.getByRole('table');
    expect(table.querySelectorAll('.club-logo')).toHaveLength(0);

    // Genau ein Umschalter, und zwar im Kopf der Spieltabelle – nicht in der Feldübersicht.
    const toggle = screen.getByRole('group', { name: 'Vereinskennzeichnung' });
    expect(toggle.closest('section')).toHaveAttribute('aria-labelledby', 'schedule-heading');
    const logoButton = screen.getByRole('button', { name: 'Logo' });
    await user.click(logoButton);
    expect(useStore.getState().tournament.display).toEqual({ clubMarker: 'logo' });
    expect(logoButton).toHaveAttribute('aria-pressed', 'true');
    // Tabelle: Logo bei FC Musterhausen, Farbpunkt als Rückfall bei SV Beispielstadt.
    for (const cell of [...within(table).getAllByTestId('match-home'), ...within(table).getAllByTestId('match-away')]) {
      const hasLogo = cell.textContent === 'FC Musterhausen';
      expect(cell.querySelector('img.club-logo')?.getAttribute('src') ?? null).toBe(hasLogo ? LOGO : null);
      expect(!!cell.querySelector('.club-dot')).toBe(!hasLogo);
    }
    // Feldübersicht: geteilter Rahmen + Logo vor dem Teamnamen.
    const blocks = document.querySelectorAll('.match-block');
    expect(blocks.length).toBe(useStore.getState().tournament.schedule!.matches.length);
    blocks.forEach((block) => expect(block).toHaveAttribute('data-marker', 'logo'));
    expect(document.querySelectorAll('.match-block .club-logo').length).toBe(blocks.length);
  });

  // Issue #5: Schrift und Logo (1,5 em) wachsen mit der Grundschrift, die Blöcke
  // waren aber fest für 12 px Schrift bemessen – Logos ragten in den Rahmen.
  it('bemisst die Spielblöcke im Logo-Modus nach der tatsächlichen Schriftgröße', async () => {
    document.documentElement.style.fontSize = '20px'; // Blockschrift 15 px, Logo 22,5 px
    try {
      const user = userEvent.setup();
      renderApp();
      await addClub(user, 'FC Musterhausen');
      await addClub(user, 'SV Beispielstadt');
      await user.click(screen.getByRole('button', { name: 'Logo für FC Musterhausen' }));
      const dialog = await screen.findByRole('dialog', { name: /Vereinslogo/ });
      const file = new File(['x'], 'logo.png', { type: 'image/png' });
      fireEvent.paste(within(dialog).getByRole('group', { name: 'Bild hier einfügen (Strg+V)' }), {
        clipboardData: { items: [{ kind: 'file', type: 'image/png', getAsFile: () => file }], files: [file] },
      });
      await screen.findByText('Logo für FC Musterhausen übernommen.');
      await user.click(within(dialog).getByRole('button', { name: 'Fertig' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      await user.click(screen.getByRole('button', { name: 'Spielplan berechnen' }));
      await screen.findByText(/Spielplan berechnet/);
      await user.click(screen.getAllByRole('button', { name: 'Logo' })[0]!);

      const logoPx = 1.5 * 15;
      const blocks = [...document.querySelectorAll<HTMLElement>('.match-block')];
      expect(blocks.length).toBeGreaterThan(0);
      for (const block of blocks) {
        // Hochformat (Standard): Höhe aus Spieldauer × Zoom. Abzüglich Rahmen und Luft
        // (oben + unten je 6 px) muss jede der vier Zeilen ein ganzes Logo fassen.
        const style = getComputedStyle(block);
        expect((Number.parseFloat(style.height) - 12) / 4).toBeGreaterThanOrEqual(logoPx);
        expect(Number.parseFloat(style.lineHeight)).toBeGreaterThanOrEqual(logoPx);
      }
    } finally {
      document.documentElement.style.fontSize = '';
    }
  });

  it('zeigt Heimteam links, „gegen“ mittig und Gastteam rechts', async () => {
    const user = userEvent.setup();
    renderApp();
    await addClub(user, 'FC Musterhausen');
    await addClub(user, 'SV Beispielstadt');
    await user.click(screen.getByRole('button', { name: 'Spielplan berechnen' }));
    await screen.findByText(/Spielplan berechnet/);

    // Ohne Logos lässt sich der Logo-Modus nicht wählen.
    expect(screen.getByRole('button', { name: 'Logo' })).toBeDisabled();

    const home = within(screen.getByRole('table')).getAllByTestId('match-home')[0]!;
    const pairing = home.parentElement!;
    const [left, middle, right] = Array.from(pairing.children);
    expect(left).toBe(home);
    expect(middle).toHaveTextContent(/^gegen$/);
    expect(right).toHaveAttribute('data-testid', 'match-away');
    // Indikator vor dem Heim- und hinter dem Gastnamen
    expect(left!.firstElementChild).toHaveClass('club-dot');
    expect(right!.lastElementChild).toHaveClass('club-dot');
  });

  it('verarbeitet beim Einfügen immer nur ein Logo gleichzeitig', async () => {
    const user = userEvent.setup();
    renderApp();
    await addClub(user, 'FC Musterhausen');
    let finish: (v: { dataUrl: string; color: string }) => void = () => {};
    const mocked = vi.mocked(processLogo);
    mocked.mockClear();
    mocked.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));

    await user.click(screen.getByRole('button', { name: 'Logo für FC Musterhausen' }));
    const dialog = await screen.findByRole('dialog', { name: /Vereinslogo/ });
    const zone = within(dialog).getByRole('group', { name: 'Bild hier einfügen (Strg+V)' });
    const paste = (name: string) => {
      const file = new File(['x'], name, { type: 'image/png' });
      fireEvent.paste(zone, { clipboardData: { items: [{ kind: 'file', type: 'image/png', getAsFile: () => file }], files: [file] } });
    };
    paste('erstes.png');
    paste('zweites.png');
    expect(mocked).toHaveBeenCalledTimes(1);

    await act(async () => finish({ dataUrl: LOGO, color: '#123456' }));
    expect(await screen.findByText('Logo für FC Musterhausen übernommen.')).toBeInTheDocument();
    expect(useStore.getState().tournament.clubs[0]).toMatchObject({ logo: LOGO, color: '#123456' });
    // Danach ist wieder Einfügen möglich.
    paste('drittes.png');
    expect(mocked).toHaveBeenCalledTimes(2);
  });
});
