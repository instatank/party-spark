import { describe, it, expect } from 'vitest';
import data from '../src/data/five_alive.json';

// 5 Alive deals five categories per turn from one deck. These checks keep
// the decks dealable: no category twice in a deck (session dedupe would see
// two "different" cards), nothing in Easy that also sits in an adult or
// specialist deck, and every label short enough for the 44px play card.

const decks = data as Record<string, string[]>;
const norm = (s: string) => s.trim().toLowerCase();

describe('5 Alive category decks', () => {
    it('has the four decks the picker offers', () => {
        expect(Object.keys(decks).sort()).toEqual(['easy', 'hard', 'holidays', 'spicy']);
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

    // The two family decks share nothing with any other deck: nothing from
    // Social (18+) can reach a family table, and Holidays never re-deals a
    // category the room just had on Easy.
    it.each(['easy', 'holidays'])('%s shares no category with any other deck', (deck) => {
        const mine = new Set(decks[deck].map(norm));
        const shared = Object.keys(decks)
            .filter(k => k !== deck)
            .flatMap(k => decks[k].filter(c => mine.has(norm(c))).map(c => `${k}: ${c}`));
        expect(shared).toEqual([]);
    });

    it('Easy stays big enough for a long family evening', () => {
        // 5 per turn: 450 is 90 turns before the session dedupe runs dry.
        expect(decks.easy.length).toBeGreaterThanOrEqual(450);
    });

    it('Holidays has room for several games before it repeats', () => {
        expect(decks.holidays.length).toBeGreaterThanOrEqual(100);
    });

    it('every label is trimmed and fits the play card', () => {
        const bad = Object.values(decks).flat().filter(c => c !== c.trim() || c.length === 0 || c.length > 34);
        expect(bad).toEqual([]);
    });
});
