import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import data from '../src/data/five_alive.json';

// 5 Alive deals five categories per turn from one deck. These checks keep
// the decks dealable and the family decks family-safe.

const decks = data as Record<string, string[]>;
const norm = (s: string) => s.trim().toLowerCase();

// General decks never share a category: switching deck means wanting a
// different game. Desi and Kids are themed selections off the same everyday
// ground, so they may reuse a general category, but never an 18+ one.
const GENERAL = ['easy', 'holidays', 'hard', 'spicy', 'easy_extras', 'hard_extras', 'social_extras'];
const THEMED = ['desi', 'kids'];
const ADULT = ['spicy', 'social_extras'];

// The picker tiles and the decks are joined only by string keys. A tile with
// no deck does not crash: it deals five blank cards. Nothing in the build or
// the typecheck sees that, so the keys are read straight out of the source.
const src = fs.readFileSync('src/components/games/FiveAliveGame.tsx', 'utf8');
const tileBlock = src.slice(src.indexOf('const DIFFICULTY_TILES'), src.indexOf('];', src.indexOf('const DIFFICULTY_TILES')));
const tileLines = tileBlock.split('\n').filter(l => /\{\s*id:\s*'/.test(l));
const tileId = (l: string) => l.match(/id:\s*'([a-z_]+)'/)![1];

const shared = (a: string, b: string) => {
    const inA = new Set(decks[a].map(norm));
    return decks[b].filter(c => inA.has(norm(c))).map(c => `${a}/${b}: ${c}`);
};

describe('5 Alive category decks', () => {
    it('every picker tile has a deck, and every deck has a tile', () => {
        expect(tileLines.map(tileId).sort()).toEqual(Object.keys(decks).sort());
    });

    it('the 18+ decks, and only those, sit behind the PIN', () => {
        const gated = tileLines.filter(l => /adult:\s*true/.test(l)).map(tileId).sort();
        expect(gated).toEqual([...ADULT].sort());
    });

    it.each(Object.keys(decks))('%s has no repeated category', (deck) => {
        const seen = new Set<string>();
        const repeats = decks[deck].filter(c => seen.has(norm(c)) || !seen.add(norm(c)));
        expect(repeats).toEqual([]);
    });

    it('general decks share no category with each other', () => {
        const clashes = GENERAL.flatMap((a, i) => GENERAL.slice(i + 1).flatMap(b => shared(a, b)));
        expect(clashes).toEqual([]);
    });

    it('Desi and Kids share nothing with an 18+ deck or with each other', () => {
        const clashes = [...THEMED.flatMap(t => ADULT.flatMap(a => shared(t, a))), ...shared('desi', 'kids')];
        expect(clashes).toEqual([]);
    });

    it('decks are big enough for an evening', () => {
        // 5 per turn: 450 is 90 turns of Easy before the session dedupe runs dry.
        expect(decks.easy.length).toBeGreaterThanOrEqual(450);
        expect(decks.holidays.length).toBeGreaterThanOrEqual(100);
        for (const d of Object.keys(decks)) expect(decks[d].length, d).toBeGreaterThanOrEqual(100);
    });

    it('every label is trimmed and fits the play card', () => {
        const bad = Object.values(decks).flat().filter(c => c !== c.trim() || c.length === 0 || c.length > 34);
        expect(bad).toEqual([]);
    });
});
