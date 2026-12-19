import { shuffle } from './SessionManager';

// Riddle Me This — the pure rules, kept out of the component so the tests can
// pin them without rendering anything.

export interface Riddle { id: string; q: string; a: string; hint: string; why?: string }
export interface RiddleDeck { id: string; name: string; tagline: string; color: string; items: Riddle[] }

// Taking turns: cracked cold 2, cracked after the hint 1, missed 0. The hint
// costs a point rather than everything, so asking for one is still worth it.
export const pointsFor = (got: boolean, hinted: boolean): number => (got ? (hinted ? 1 : 2) : 0);

// Deal `count` riddles, unseen-this-session first. When the unseen pile runs
// short the rest come from riddles already seen, so a long evening never
// dead-ends; it just starts repeating. Never deals the same riddle twice in one
// round.
export const dealRiddles = (pool: Riddle[], count: number, seen: (id: string) => boolean): Riddle[] => {
    const fresh = shuffle(pool.filter(r => !seen(r.id)));
    const stale = shuffle(pool.filter(r => seen(r.id)));
    return [...fresh, ...stale].slice(0, Math.min(count, pool.length));
};
