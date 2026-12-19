import { describe, it, expect } from 'vitest';
import data from '../src/data/five_alive.json';

// 5 Alive deals five categories per turn from one deck. These checks keep
// the decks dealable: no category twice in a deck (session dedupe would see
// two "different" cards), nothing in Easy that also sits in an adult or
// specialist deck, and every label short enough for the 44px play card.

const decks = data as Record<string, string[]>;
const norm = (s: string) => s.trim().toLowerCase();

describe('5 Alive category decks', () => {
    it('has the three decks the picker offers', () => {
        expect(Object.keys(decks).sort()).toEqual(['easy', 'hard', 'spicy']);
    });

    it.each(Object.keys(decks))('%s has no repeated category', (deck) => {
        const seen = new Map<string, string>();
        const repeats: string[] = [];
        for (const c of decks[deck]) {
            if (seen.has(norm(c))) repeats.push(c);
            seen.set(norm(c), c);
        }
        expect(repeats).toEqual([]);
    });

    it('Easy shares no category with Hard or Social (18+)', () => {
        const easy = new Set(decks.easy.map(norm));
        const shared = [...decks.hard, ...decks.spicy].filter(c => easy.has(norm(c)));
        expect(shared).toEqual([]);
    });

    it('Easy stays big enough for a long family evening', () => {
        // 5 per turn: 450 is 90 turns before the session dedupe runs dry.
        expect(decks.easy.length).toBeGreaterThanOrEqual(450);
    });

    it('every label is trimmed and fits the play card', () => {
        const bad = Object.values(decks).flat().filter(c => c !== c.trim() || c.length === 0 || c.length > 34);
        expect(bad).toEqual([]);
    });
});
