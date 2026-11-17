/**
 * Datenmodell des Turnierplaners.
 *
 * Die Zod-Schemas sind die einzige Quelle der Wahrheit: Aus ihnen werden
 * die TypeScript-Typen abgeleitet und das JSON-Schema unter
 * `schema/tournament.schema.json` generiert (`npm run schema`).
 * Ein späteres Backend (SQLite/Postgres) kann sich an diesem Schema orientieren.
 */
import { z } from 'zod';

export const SCHEMA_VERSION = 1 as const;

/** Höchstlänge eines Logos als Data-URL (Zeichen). */
export const LOGO_MAX_LENGTH = 200_000;

const id = z.string().min(1).max(64).describe('Stabile, eindeutige ID (z. B. UUID)');

/** Lokale Datum/Uhrzeit ohne Zeitzone: `YYYY-MM-DDTHH:mm`. */
export const localDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Format YYYY-MM-DDTHH:mm erwartet')
  .describe('Lokale Datum/Uhrzeit des Veranstaltungsorts, ohne Zeitzone');

export const fieldTypeSchema = z
  .enum(['jugendtore', 'minitore', 'andere'])
  .describe('Art des Spielfelds');

export const fieldSchema = z
  .object({
    id,
    name: z.string().trim().min(1).max(60),
    type: fieldTypeSchema,
    /** Freitext, z. B. bei Typ "andere" oder für Hinweise wie "Kunstrasen". */
    note: z.string().max(120).optional(),
  })
  .describe('Spielfeld');

export const clubSchema = z
  .object({
    id,
    name: z.string().trim().min(1).max(80),
    /** Farbe für die grafische Darstellung, Hex `#rrggbb`. */
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    /** Optionales Vereinslogo, verkleinert (≤ 128 px) als PNG/WebP-Data-URL. */
    logo: z
      .string()
      .max(LOGO_MAX_LENGTH)
      .regex(/^data:image\/(png|webp);base64,[A-Za-z0-9+/]+=*$/, 'PNG- oder WebP-Data-URL erwartet')
      .optional(),
  })
  .describe('Verein');

export const teamSchema = z
  .object({
    id,
    clubId: id,
    /** Reihenfolge innerhalb des Vereins; bestimmt die römische Nummer. */
    order: z.number().int().min(0),
    /** Optionaler eigener Name; ohne ihn gilt "Vereinsname + römische Nummer". */
    customName: z.string().trim().min(1).max(80).optional(),
  })
  .describe('Mannschaft eines Vereins');

export const configSchema = z
  .object({
    rounds: z.number().int().min(1).max(30).describe('Anzahl der Spielrunden'),
    gameDurationMin: z.number().int().min(1).max(120).describe('Spieldauer in Minuten'),
    breakMin: z.number().int().min(0).max(60).describe('Pause zwischen den Spielen in Minuten'),
    start: localDateTime.describe('Beginn des Turniers'),
    /** Startwert des Zufallsgenerators – gleicher Seed ⇒ gleicher Spielplan. */
    seed: z.number().int().min(0).max(2 ** 31 - 1),
  })
  .describe('Turnierparameter');

export const matchSchema = z
  .object({
    id,
    round: z.number().int().min(1).describe('Logische Spielrunde (1-basiert)'),
    slot: z.number().int().min(0).describe('Zeitfenster (0-basiert)'),
    fieldId: id,
    homeTeamId: id,
    awayTeamId: id,
    start: localDateTime,
    end: localDateTime,
    derby: z.boolean().describe('Teams desselben Vereins'),
    meeting: z.number().int().min(1).describe('Wie oft sich die Teams bis inkl. dieses Spiels begegnet sind'),
  })
  .describe('Begegnung');

export const byeSchema = z.object({
  round: z.number().int().min(1),
  teamId: id,
});

export const teamStatsSchema = z.object({
  teamId: id,
  games: z.number().int().min(0),
  byes: z.number().int().min(0),
  derbies: z.number().int().min(0),
  repeats: z.number().int().min(0),
});

export const scheduleSchema = z
  .object({
    generatedAt: z.string().describe('ISO-Zeitstempel der Berechnung'),
    /** Fingerabdruck der Eingaben; weicht er ab, ist der Plan veraltet. */
    inputKey: z.string(),
    matches: z.array(matchSchema),
    byes: z.array(byeSchema),
    stats: z.array(teamStatsSchema),
    summary: z.object({
      derbies: z.number().int().min(0),
      repeats: z.number().int().min(0),
      minGames: z.number().int().min(0),
      maxGames: z.number().int().min(0),
      slots: z.number().int().min(0),
      end: localDateTime.nullable(),
    }),
  })
  .describe('Berechneter Spielplan');

export const clubMarkerSchema = z
  .enum(['color', 'logo'])
  .describe('Vereinskennzeichnung in Spieltabelle und Feldübersicht: Farbpunkt oder Logo');

/**
 * Darstellungsoptionen. Bewusst nicht Teil von `config`, damit eine Änderung
 * den Spielplan nicht als veraltet markiert.
 */
export const displaySchema = z
  .object({
    clubMarker: clubMarkerSchema,
  })
  .describe('Darstellungsoptionen');

export const tournamentSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    id,
    name: z.string().trim().min(1).max(100),
    clubs: z.array(clubSchema),
    teams: z.array(teamSchema),
    fields: z.array(fieldSchema).min(1),
    config: configSchema,
    schedule: scheduleSchema.nullable(),
    display: displaySchema.optional(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .superRefine((t, ctx) => {
    const clubIds = new Set(t.clubs.map((c) => c.id));
    t.teams.forEach((team, i) => {
      if (!clubIds.has(team.clubId)) {
        ctx.addIssue({ code: 'custom', path: ['teams', i, 'clubId'], message: 'Unbekannter Verein' });
      }
    });
  })
  .describe('Kinderfestival-Turnier');

export type FieldType = z.infer<typeof fieldTypeSchema>;
export type Field = z.infer<typeof fieldSchema>;
export type Club = z.infer<typeof clubSchema>;
export type Team = z.infer<typeof teamSchema>;
export type TournamentConfig = z.infer<typeof configSchema>;
export type Match = z.infer<typeof matchSchema>;
export type Bye = z.infer<typeof byeSchema>;
export type TeamStats = z.infer<typeof teamStatsSchema>;
export type Schedule = z.infer<typeof scheduleSchema>;
export type ClubMarker = z.infer<typeof clubMarkerSchema>;
export type Display = z.infer<typeof displaySchema>;
export type Tournament = z.infer<typeof tournamentSchema>;
