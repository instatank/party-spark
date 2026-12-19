import { describe, expect, it } from 'vitest';
import data from '../src/data/riddles.json';
import { dealRiddles, pointsFor, type Riddle, type RiddleDeck } from '../src/services/riddleEngine';

// THE RIDDLE BAR. A riddle is only worth dealing if it has exactly one answer
// a family will accept, a hint that nudges without giving it away, and fits
// on the card. Quality is an authoring judgement; these pin the measurable part.

const decks = (data as { decks: RiddleDeck[] }).decks;
const all = decks.flatMap(d => d.items);
const norm = (s: string) => s.toLowerCase().replace(/^(a|an|the|your)\s+/, '').replace(/[^a-z0-9 ]/g, '').trim();

// Words that legitimately appear in both a hint and an answer without
// giving anything away.
const STOP = new Set(['the', 'your', 'letter', 'because', 'they', 'there', 'their', 'with', 'just', 'it', 'its']);

describe('Riddle Me This deck', () => {
    it('ships three decks by difficulty, kids first', () => {
        expect(decks.map(d => d.id)).toEqual(['kids', 'family', 'tricky']);
    });

    it('every deck is deep enough for several rounds of 10', () => {
        for (const d of decks) expect(d.items.length, d.id).toBeGreaterThanOrEqual(45);
    });

    // Ids are session-dedupe keys: append new riddles, never renumber.
    it('ids are unique and prefixed by deck', () => {
        const prefix: Record<string, string> = { kids: 'k_', family: 'm_', tricky: 'h_' };
        for (const d of decks) for (const r of d.items) expect(r.id.startsWith(prefix[d.id]), r.id).toBe(true);
        expect(new Set(all.map(r => r.id)).size).toBe(all.length);
    });

    it('every riddle has a question, an answer and a hint, and fits on the card', () => {
        for (const r of all) {
            expect(r.q.trim().endsWith('?'), r.id).toBe(true);
            expect(r.q.length, r.id).toBeLessThanOrEqual(160);
            expect(r.a.length, r.id).toBeGreaterThan(0);
            expect(r.a.length, r.id).toBeLessThanOrEqual(50);
            expect(r.hint.length, r.id).toBeGreaterThan(0);
            expect(r.hint.length, r.id).toBeLessThanOrEqual(80);
            if (r.why !== undefined) expect(r.why.length, r.id).toBeLessThanOrEqual(140);
        }
    });

    // The same answer twice means the same riddle told twice, however it's worded.
    it('no answer or question repeats anywhere', () => {
        const answers = all.map(r => norm(r.a));
        expect(answers.filter((a, i) => answers.indexOf(a) !== i)).toEqual([]);
        const qs = all.map(r => norm(r.q));
        expect(qs.filter((q, i) => qs.indexOf(q) !== i)).toEqual([]);
    });

    // A hint may not contain a word of the answer, unless the question already
    // says it.
    it('no hint gives the answer away', () => {
        const leaks: string[] = [];
        for (const r of all) {
            const hint = ` ${r.hint.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
            const q = ` ${r.q.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
            for (const w of r.a.toLowerCase().split(/[^a-z0-9]+/)) {
                if (w.length < 4 || STOP.has(w) || q.includes(` ${w} `)) continue;
                if (hint.includes(` ${w} `)) leaks.push(`${r.id}: "${w}"`);
            }
        }
        expect(leaks).toEqual([]);
    });
});

describe('Riddle Me This rules', () => {
    it('scores 2 cracked cold, 1 with the hint, 0 missed', () => {
        expect(pointsFor(true, false)).toBe(2);
        expect(pointsFor(true, true)).toBe(1);
        expect(pointsFor(false, false)).toBe(0);
        expect(pointsFor(false, true)).toBe(0);
    });

    const pool: Riddle[] = Array.from({ length: 20 }, (_, i) => ({ id: `r${i}`, q: '?', a: 'a', hint: 'h' }));

    it('deals unseen riddles first, and never one twice in a round', () => {
        const seen = new Set(pool.slice(0, 15).map(r => r.id));
        const hand = dealRiddles(pool, 10, id => seen.has(id));
        expect(hand).toHaveLength(10);
        expect(new Set(hand.map(r => r.id)).size).toBe(10);
        // all five unseen come first
        expect(hand.slice(0, 5).every(r => !seen.has(r.id))).toBe(true);
    });

    it('falls back to seen riddles rather than dealing a short round, and caps at the pool', () => {
        expect(dealRiddles(pool, 10, () => true)).toHaveLength(10);
        expect(dealRiddles(pool, 50, () => false)).toHaveLength(20);
    });
});
