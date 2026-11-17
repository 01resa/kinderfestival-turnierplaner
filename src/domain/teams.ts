import type { Club, Team } from './model';

const ROMAN: ReadonlyArray<[number, string]> = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
  [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];

export function toRoman(n: number): string {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('Nur positive ganze Zahlen');
  let rest = n;
  let out = '';
  for (const [value, sym] of ROMAN) {
    while (rest >= value) {
      out += sym;
      rest -= value;
    }
  }
  return out;
}

/** Teams eines Vereins in ihrer festgelegten Reihenfolge. */
export function teamsOfClub(teams: readonly Team[], clubId: string): Team[] {
  return teams.filter((t) => t.clubId === clubId).sort((a, b) => a.order - b.order);
}

/**
 * Anzeigename eines Teams: eigener Name, sonst Vereinsname plus römische
 * Nummer ("FC Musterhausen II"). Meldet ein Verein nur ein Team, entfällt
 * die Nummer.
 */
export function teamDisplayName(team: Team, clubs: readonly Club[], teams: readonly Team[]): string {
  if (team.customName) return team.customName;
  const club = clubs.find((c) => c.id === team.clubId);
  const clubName = club?.name ?? '?';
  const siblings = teamsOfClub(teams, team.clubId);
  if (siblings.length <= 1) return clubName;
  return `${clubName} ${toRoman(siblings.indexOf(team) + 1)}`;
}

/** Map teamId → Anzeigename für schnelle Nachschlagen in Listen. */
export function teamNameMap(clubs: readonly Club[], teams: readonly Team[]): Map<string, string> {
  return new Map(teams.map((t) => [t.id, teamDisplayName(t, clubs, teams)]));
}

/** Reihenfolge nach Entfernen/Umsortieren lückenlos neu vergeben. */
export function renumberClubTeams(teams: readonly Team[], clubId: string): Team[] {
  const ordered = teamsOfClub(teams, clubId);
  const newOrder = new Map(ordered.map((t, i) => [t.id, i]));
  return teams.map((t) => (newOrder.has(t.id) ? { ...t, order: newOrder.get(t.id)! } : t));
}

/**
 * Farbpalette für Vereine. Die ersten zwölf sind kräftig genug für weißen
 * Text und werden neuen Vereinen der Reihe nach zugewiesen; danach folgen
 * weitere typische Vereinsfarben (auch helle wie Gelb oder Weiß – die
 * Textfarbe wird dafür per `contrastText` gewählt).
 */
export const CLUB_COLORS = [
  '#1565C0', '#C62828', '#2E7D32', '#6A1B9A', '#AD1457', '#00695C',
  '#4E342E', '#283593', '#BF360C', '#37474F', '#33691E', '#0277BD',
  '#0D47A1', '#880E4F', '#1B5E20', '#43A047', '#4FC3F7', '#EF6C00',
  '#FFB300', '#FDD835', '#9E9E9E', '#000000', '#FFFFFF', '#D81B60',
] as const;

export function nextClubColor(clubs: readonly Club[]): string {
  const used = new Set(clubs.map((c) => c.color.toUpperCase()));
  return CLUB_COLORS.find((c) => !used.has(c)) ?? CLUB_COLORS[clubs.length % CLUB_COLORS.length]!;
}
