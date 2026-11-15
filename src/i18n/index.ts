import { de, type MessageKey } from './de';

export type { MessageKey };
export type MessageParams = Record<string, string | number>;

const messages: Record<string, string> = de;

/** Übersetzt einen Schlüssel und setzt Platzhalter `{name}` ein. */
export function t(key: MessageKey | (string & {}), params?: MessageParams): string {
  const template = messages[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`));
}

export const locale = 'de-DE';

export function formatDateTime(local: string): string {
  const [date, time] = local.split('T') as [string, string];
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const weekday = new Date(y, m - 1, d).toLocaleDateString(locale, { weekday: 'long' });
  return `${weekday}, ${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.${y}, ${time} Uhr`;
}
