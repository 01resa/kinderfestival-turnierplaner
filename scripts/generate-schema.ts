/**
 * Erzeugt schema/tournament.schema.json aus den Zod-Schemas.
 * Aufruf: npm run schema
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { tournamentSchema } from '../src/domain/model.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'schema/tournament.schema.json');

const jsonSchema = {
  ...z.toJSONSchema(tournamentSchema, { target: 'draft-2020-12' }),
  $id: 'https://github.com/01resa/kinderfestival-turnierplaner/schema/tournament.schema.json',
  title: 'Kinderfestival-Turnier',
};

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(jsonSchema, null, 2) + '\n');
console.log(`JSON-Schema geschrieben: ${out}`);
