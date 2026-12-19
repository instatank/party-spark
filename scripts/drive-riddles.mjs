// DEV-only drive of Riddle Me This.
//   npm run build && npx vite preview --port 4173
//   node scripts/drive-riddles.mjs [http://localhost:4173] [--shots DIR]
// TOGETHER (no names): a 10-riddle round of Little Riddlers. Every riddle on
// screen must come from THE DECK THAT WAS TAPPED; the hint shown is that
// riddle's own hint; the answer is nowhere on screen until Reveal and is that
// riddle's answer after; the round-end count equals the drive's own tally and
// the "got away" list is exactly the missed riddles; "Ten more" deals none of
// the first ten again.
// TURNS (two names, seeded into the shared roster): Head Scratchers, 4 riddles
// each; the riddle alternates between the two names in order; the final scores
// match 2 cold / 1 hinted / 0 missed, recomputed here.
import fs from 'node:fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer');

const BASE = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'http://localhost:4173';
const shotsAt = process.argv.indexOf('--shots');
const SHOTS = shotsAt > -1 ? process.argv[shotsAt + 1] : null;
const data = JSON.parse(fs.readFileSync(new URL('../src/data/riddles.json', import.meta.url)));
const byQ = new Map(data.decks.flatMap(d => d.items.map(r => [r.q, { r, deck: d.id }])));

const sleep = ms => new Promise(r => setTimeout(r, ms));
const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };

const browser = await puppeteer.launch({
  ...(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}),
  headless: 'new', args: ['--no-sandbox'],
});

async function open(teams) {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844 });
  page.on('pageerror', e => fails.push(`[pageerror] ${e.message}`));
  await page.evaluateOnNewDocument(t => {
    localStorage.setItem('party_spark_session', JSON.stringify({ startTime: Date.now(), lastActivity: Date.now(), usedContent: {}, teams: t }));
  }, teams);
  await page.goto(BASE, { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => document.querySelector('button[aria-label="New games"]'), { timeout: 15000 });
  await page.click('button[aria-label="New games"]');
  await sleep(300);
  await click(page, '.game-card h3', 'Riddle Me This');
  await page.waitForFunction(() => document.body.innerText.includes('Little Riddlers'), { timeout: 10000 });
  return page;
}
const click = (page, sel, text) => page.evaluate((sel, text) => {
  const el = [...document.querySelectorAll(sel)].find(e => e.textContent.trim().toLowerCase().includes(text.toLowerCase()));
  if (el) el.click(); return Boolean(el);
}, sel, text);
const text = (page, id) => page.evaluate(id => document.querySelector(`[data-testid="${id}"]`)?.textContent.trim() ?? null, id);
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });

// Plays one riddle. Returns { r, hinted, got }.
async function playOne(page, deck, i, { hint, got }) {
  await page.waitForSelector('[data-testid="riddle-q"]');
  const q = await text(page, 'riddle-q');
  const hit = byQ.get(q);
  check(hit, `riddle ${i}: "${q}" is not in riddles.json`);
  if (!hit) return null;
  check(hit.deck === deck, `riddle ${i}: from deck ${hit.deck}, expected ${deck}`);
  check(!(await text(page, 'riddle-a')), `riddle ${i}: answer on screen before reveal`);
  if (hint) {
    check(await click(page, 'button', 'Hint'), `riddle ${i}: no hint button`);
    await sleep(150);
    check((await text(page, 'riddle-hint')) === `Hint${hit.r.hint}`, `riddle ${i}: wrong hint shown`);
  }
  if (i === 1) await shot(page, `play-${deck}`);
  check(await click(page, 'button', 'Reveal'), `riddle ${i}: no reveal button`);
  await sleep(150);
  check((await text(page, 'riddle-a')) === hit.r.a, `riddle ${i}: answer shown "${await text(page, 'riddle-a')}" != "${hit.r.a}"`);
  if (i === 1) await shot(page, `reveal-${deck}`);
  check(await click(page, 'button', got ? 'Got it' : 'Missed it'), `riddle ${i}: no verdict button`);
  await sleep(200);
  return { r: hit.r, hinted: hint, got };
}

// ---- TOGETHER ----
{
  const page = await open([]);
  await shot(page, 'setup');
  check(await click(page, 'h3', 'Little Riddlers'), 'no Little Riddlers tile');
  const played = [];
  for (let i = 1; i <= 10; i++) played.push(await playOne(page, 'kids', i, { hint: i % 3 === 0, got: i % 4 !== 0 }));
  await page.waitForSelector('[data-testid="riddle-cracked"]', { timeout: 5000 });
  await shot(page, 'round-end');
  const cracked = Number(await text(page, 'riddle-cracked'));
  const expectCracked = played.filter(p => p?.got).length;
  check(cracked === expectCracked, `round end says ${cracked} cracked, drive counted ${expectCracked}`);
  const body = await page.evaluate(() => document.body.innerText);
  for (const p of played.filter(p => p && !p.got)) check(body.includes(p.r.a), `missed riddle ${p.r.id} not in "got away" list`);
  for (const p of played.filter(p => p && p.got)) check(!body.includes(p.r.q), `cracked riddle ${p.r.id} listed as got away`);
  const firstIds = new Set(played.map(p => p?.r.id));
  check(await click(page, 'button', 'Ten more'), 'no Ten more');
  for (let i = 1; i <= 10; i++) {
    await page.waitForSelector('[data-testid="riddle-q"]');
    const q = await text(page, 'riddle-q');
    check(!firstIds.has(byQ.get(q)?.r.id), `round 2 repeated "${q}"`);
    await click(page, 'button', 'Reveal'); await sleep(100);
    await click(page, 'button', 'Got it'); await sleep(150);
  }
  check(Number(await text(page, 'riddle-cracked')) === 10, 'round 2 should show 10 cracked');
  await page.close();
}

// ---- TURNS ----
{
  const names = ['Aarav', 'Ankit'];
  const page = await open(names);
  check(await page.evaluate(() => document.body.innerText.includes('Taking turns')), 'setup does not say taking turns with 2 names');
  check(await click(page, 'h3', 'Head Scratchers'), 'no Head Scratchers tile');
  const score = { Aarav: 0, Ankit: 0 };
  for (let i = 1; i <= 8; i++) {
    await page.waitForSelector('[data-testid="riddle-q"]');
    const whose = names[(i - 1) % 2];
    const banner = await page.evaluate(() => document.body.innerText);
    check(banner.includes(`${whose}'s riddle`), `riddle ${i}: expected ${whose}'s turn`);
    const plan = { hint: i % 2 === 0 || i === 3, got: i !== 5 };
    const res = await playOne(page, 'tricky', i, plan);
    if (res) score[whose] += res.got ? (res.hinted ? 1 : 2) : 0;
  }
  await page.waitForFunction(() => document.body.innerText.includes('Final Scores'), { timeout: 5000 });
  await shot(page, 'end');
  const body = await page.evaluate(() => document.body.innerText);
  for (const n of names) check(new RegExp(`${n}\\s*\\n?\\s*${score[n]}\\b`).test(body), `${n} should have ${score[n]} points; screen: ${body.replace(/\n/g, ' | ').slice(0, 300)}`);
  await page.close();
}

await browser.close();
if (fails.length) { console.log(`✗ ${fails.length} failure(s)`); for (const f of fails) console.log('   ' + f); process.exit(1); }
console.log('✓ Riddle Me This: together round + ten more, turns game — every riddle, hint, answer and score checked');
