// PartySpark dev-only drive: the Christmas decks in 5 Alive (Holidays) and
// Fact or Fiction. Charades' Christmas deck is covered by
// drive-charades-one-clue.mjs. Checks the cards on screen come from the right
// deck, and that Fact or Fiction's verdict agrees with the JSON.
//
// Usage: npm run build && npx vite preview --port 4173 &
//        node scripts/drive-christmas.mjs [http://localhost:4173] [screenshot dir]
import fs from 'node:fs';
import { createRequire } from 'module';
const puppeteer = createRequire(import.meta.url)('puppeteer');

const BASE = process.argv[2] || 'http://localhost:4173';
const SHOTS = process.argv[3];
const read = f => JSON.parse(fs.readFileSync(new URL(`../src/data/${f}.json`, import.meta.url), 'utf8'));
const FACTS = new Map(read('fact_or_fiction').categories.find(c => c.id === 'christmas').questions.map(q => [q.text, q]));
const HOLIDAYS = new Set(read('five_alive').holidays);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fail = [];
const check = (ok, msg) => { console.log(`  ${ok ? '✓' : '✗'} ${msg}`); if (!ok) fail.push(msg); };

const browser = await puppeteer.launch({
  ...(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}),
  headless: 'new', args: ['--no-sandbox'],
});

const open = async game => {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844 });
  page.on('pageerror', e => fail.push(`[pageerror] ${e.message}`));
  page.on('dialog', d => d.accept().catch(() => {}));
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await tap(page, '.game-card h3', game);
  return page;
};
/** Wait for the element, then click it. */
const tap = async (page, sel, text) => {
  await page.waitForFunction((sel, text) => {
    const el = [...document.querySelectorAll(sel)].find(e => e.textContent.trim().toLowerCase().startsWith(text.toLowerCase()));
    if (el) el.click();
    return !!el;
  }, { timeout: 15000 }, sel, text);
  await sleep(350);
};
/** Any exact element text on screen that belongs to `known`. */
const onScreen = (page, known) => page.evaluate(k => {
  const set = new Set(k);
  const clean = s => s.trim().replace(/^["“]|["”]$/g, '');
  return [...document.querySelectorAll('h1,h2,h3,p,span,div')].map(e => clean(e.textContent)).find(t => set.has(t)) ?? null;
}, [...known]);
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

const facts = async () => {
  const page = await open('Fact or Fiction');
  await page.waitForFunction(() => document.body.innerText.includes('Christmas'));
  await shot(page, 'fof-picker');
  await tap(page, 'button h3', 'Christmas');
  const seen = [];
  for (let i = 0; i < 12; i++) {
    const text = await onScreen(page, FACTS.keys());
    if (!text) { check(false, `card ${i + 1} is not a Christmas question: ${(await page.evaluate(() => document.body.innerText)).slice(0, 200)}`); break; }
    const q = FACTS.get(text);
    seen.push(q);
    if (i === 0) await shot(page, 'fof-card');
    // Always answer correctly: twelve in a row with no strike means the
    // app's idea of the truth matches the JSON, and it climbs every level.
    await page.evaluate(want => [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === want).click(), q.isFact ? 'FACT' : 'FICTION');
    await sleep(350);
    const body = await page.evaluate(() => document.body.innerText);
    if (!body.includes(q.explanation)) check(false, `no explanation shown for "${text}"`);
    if (i === 0) await shot(page, 'fof-reveal');
    await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /next|continue/i.test(b.textContent)).click());
    await sleep(350);
  }
  check(seen.length === 12 && new Set(seen.map(q => q.id)).size === 12, `Fact or Fiction: ${seen.length} Christmas questions, no repeats`);
  check(seen.slice(0, 10).every((q, i) => q.difficultyLevel === i + 1), `right answers climb a level each time (${seen.map(q => q.difficultyLevel).join(' ')})`);
};

const alive = async () => {
  const page = await open('5 Alive');
  await tap(page, 'button', 'Just Play').catch(() => {});
  await tap(page, 'button h3', 'Holidays');
  await sleep(800);
  const cat = await onScreen(page, HOLIDAYS);
  await shot(page, 'alive');
  check(!!cat, `5 Alive Holidays deals from its own deck (${cat ?? (await page.evaluate(() => document.body.innerText)).slice(0, 300)})`);
};

// One at a time: Chromium pauses animation frames in a background tab, and
// both the round clock and waitForFunction run on them.
for (const run of [facts, alive]) await run().catch(e => check(false, `[drive] ${e.message}`));
await browser.close();
for (const f of fail.filter(f => f.startsWith('[page'))) console.log(`  ✗ ${f}`);
console.log(fail.length ? `\n${fail.length} failure(s)` : '\nChristmas drive clean');
process.exit(fail.length ? 1 : 0);
