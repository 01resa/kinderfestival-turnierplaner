#!/usr/bin/env node
/**
 * Fährt die laufende App in Headless-Chromium wie ein Nutzer.
 *
 *   node driver.mjs shots [--url URL] [--clubs 4,4,1] [--rounds 5] [--out DIR]
 *       Legt Vereine/Teams über die UI an, setzt optional die Rundenzahl,
 *       berechnet den Plan und speichert Screenshots der Spielliste:
 *       desktop-light, desktop-dark, mobile (390 px), print (Druck-Media).
 *       Prüft: Konsolenfehler, horizontales Scrollen am Handy, Tabellenstruktur.
 *   node driver.mjs page [--url URL] [--out DIR]
 *       Ganzseitiger Screenshot des Ist-Zustands (frischer Browser, leere DB).
 *
 * Voraussetzung: setup.sh einmal ausführen, dann `source $RUN_HOME/env.sh`.
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const runHome = process.env.RUN_HOME ?? join(homedir(), '.cache/run-kinderfestival');
const { chromium } = createRequire(join(runHome, 'package.json'))('playwright');

const [cmd = 'shots', ...rest] = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : fallback;
};
const url = opt('url', 'http://localhost:5173/');
const out = opt('out', '/tmp/kft-shots');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errors = [];
const watch = (page) => {
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
};

async function buildTournament(page, clubSizes, rounds) {
  await page.goto(url);
  const names = ['FC Musterhausen', 'SV Beispielstadt', 'TSV Vorbild', 'SC Probedorf'];
  for (const [i, size] of clubSizes.entries()) {
    await page.getByLabel('Name des Vereins').fill(names[i]);
    await page.getByRole('button', { name: 'Verein hinzufügen' }).first().click();
    for (let t = 1; t < size; t++) {
      await page.getByRole('button', { name: `Weiteres Team für ${names[i]} melden` }).click();
    }
  }
  if (rounds) {
    await page.getByRole('tab', { name: /Turniereinstellungen/ }).click();
    const field = page.getByLabel('Spielrunden');
    await field.fill(String(rounds));
    await field.press('Enter');
  }
  await page.getByRole('tab', { name: /Spielplan erzeugen/ }).click();
  await page.getByRole('main').getByRole('button', { name: 'Spielplan berechnen' }).click();
  await page.getByText(/Spielplan berechnet/).waitFor();
  // Fixierte Kopfleiste und Snackbar verdecken sonst Teile von Element-Screenshots.
  await page.addStyleTag({ content: 'header.MuiAppBar-root, .MuiSnackbar-root { display: none !important; }' });
  await page.waitForTimeout(300);
}

if (cmd === 'page') {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  watch(page);
  await page.goto(url);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(out, 'page.png'), fullPage: true });
  console.log('screenshot', join(out, 'page.png'));
} else if (cmd === 'shots') {
  const clubs = opt('clubs', '4,4,1').split(',').map(Number);
  const rounds = opt('rounds') ? Number(opt('rounds')) : undefined;
  const variants = [
    { name: 'desktop-light', viewport: { width: 1280, height: 900 }, colorScheme: 'light' },
    { name: 'desktop-dark', viewport: { width: 1280, height: 900 }, colorScheme: 'dark' },
    { name: 'mobile', viewport: { width: 390, height: 844 }, colorScheme: 'light', isMobile: true, deviceScaleFactor: 2 },
    { name: 'print', viewport: { width: 1280, height: 900 }, colorScheme: 'light', media: 'print' },
  ];
  for (const v of variants) {
    const ctx = await browser.newContext({
      viewport: v.viewport,
      colorScheme: v.colorScheme,
      isMobile: v.isMobile,
      deviceScaleFactor: v.deviceScaleFactor ?? 1,
    });
    const page = await ctx.newPage();
    watch(page);
    await buildTournament(page, clubs, rounds);
    const table = page.locator('#schedule table');
    if (v.media) {
      await page.emulateMedia({ media: v.media });
      await page.screenshot({ path: join(out, `${v.name}.png`), fullPage: true });
    } else {
      await table.scrollIntoViewIfNeeded();
      await table.screenshot({ path: join(out, `${v.name}.png`) });
    }
    if (v.name === 'desktop-light') {
      const rows = await table.locator('tr').count();
      const groups = await table.locator('tbody').count();
      const byes = await table.locator('tr.round-footer').count();
      console.log(`table: ${rows} rows, ${groups} rounds, ${byes} bye footers`);
    }
    if (v.isMobile) {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      console.log(`mobile horizontal overflow: ${overflow}px`);
    }
    console.log('screenshot', join(out, `${v.name}.png`));
    await ctx.close();
  }
} else {
  console.error(`unknown command: ${cmd}`);
  process.exitCode = 2;
}

await browser.close();
console.log('console errors:', errors.length ? errors : 'none');
if (errors.length) process.exitCode = 1;
