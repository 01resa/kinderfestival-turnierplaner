/**
 * Zeit-Hilfsfunktionen für lokale Datum/Uhrzeit-Strings (`YYYY-MM-DDTHH:mm`).
 * Gerechnet wird intern in UTC, damit Sommerzeit-Umstellungen und die
 * Zeitzone des Geräts keine Rolle spielen – maßgeblich ist die Ortszeit am Platz.
 */

const pad = (n: number) => String(n).padStart(2, '0');

export function parseLocal(value: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) throw new Error(`Ungültige Zeitangabe: ${value}`);
  const [, y, mo, d, h, mi] = m.map(Number) as [number, number, number, number, number, number];
  return Date.UTC(y, mo - 1, d, h, mi);
}

export function formatLocal(utcMs: number): string {
  const d = new Date(utcMs);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function addMinutes(value: string, minutes: number): string {
  return formatLocal(parseLocal(value) + minutes * 60_000);
}

/** Differenz b − a in Minuten. */
export function diffMinutes(a: string, b: string): number {
  return Math.round((parseLocal(b) - parseLocal(a)) / 60_000);
}

export function timeOf(value: string): string {
  return value.slice(11, 16);
}

/** Aktuelle lokale Gerätezeit im selben Format. */
export function nowLocal(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

/** Nächster Samstag (heute zählt nicht, wenn es schon Samstag ist) um 10:30 Uhr. */
export function nextSaturdayAt(now: Date = new Date(), time = '10:30'): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const delta = (6 - d.getDay() + 7) % 7 || 7;
  d.setDate(d.getDate() + delta);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${time}`;
}
