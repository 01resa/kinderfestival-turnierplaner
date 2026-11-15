/**
 * Fachliche Grenzen eines Kinderfestivals. Der Spielplan-Algorithmus ist für
 * genau diesen Bereich vollständig getestet (`configurations.test.ts`).
 *
 * Die Grenzen werden in Oberfläche und Store durchgesetzt, nicht im
 * Datenschema – so lassen sich ältere Turniere/Exporte weiterhin laden.
 */
export const LIMITS = {
  maxClubs: 4,
  maxTeamsPerClub: 5,
  maxRounds: 6,
} as const;
