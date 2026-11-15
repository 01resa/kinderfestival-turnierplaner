import { SCHEMA_VERSION, type Field, type FieldType, type Tournament } from './model';
import { nextSaturdayAt } from './time';

export const DEFAULTS = {
  rounds: 5,
  gameDurationMin: 10,
  breakMin: 3,
  fieldCount: 3,
  startTime: '10:30',
} as const;

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function newField(index: number, type: FieldType = 'jugendtore'): Field {
  return { id: newId(), name: `Feld ${index + 1}`, type };
}

export function createTournament(now: Date = new Date()): Tournament {
  const ts = now.toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId(),
    name: 'Kinderfestival',
    clubs: [],
    teams: [],
    fields: Array.from({ length: DEFAULTS.fieldCount }, (_, i) => newField(i)),
    config: {
      rounds: DEFAULTS.rounds,
      gameDurationMin: DEFAULTS.gameDurationMin,
      breakMin: DEFAULTS.breakMin,
      start: nextSaturdayAt(now, DEFAULTS.startTime),
      seed: 1,
    },
    schedule: null,
    createdAt: ts,
    updatedAt: ts,
  };
}
