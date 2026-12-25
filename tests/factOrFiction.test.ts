import { describe, it, expect } from 'vitest';
import data from '../src/data/fact_or_fiction.json';
import quiz from '../src/data/christmas_quiz.json';

// Fact or Fiction climbs one difficulty level per right answer and resets to
// level 1 for every team, so a level with no questions, or one where every
// answer is the same, is invisible in the build and obvious at the table.
const all = data.categories.flatMap(c => c.questions);
const xmas = data.categories.find(c => c.id === 'christmas')!.questions;

describe('Fact or Fiction questions', () => {
    it('ids are unique and no statement repeats inside a topic', () => {
        expect(new Set(all.map(q => q.id)).size).toBe(all.length);
        for (const c of data.categories) {
            expect(new Set(c.questions.map(q => q.text.toLowerCase())).size, c.id).toBe(c.questions.length);
        }
    });
});

describe('the Christmas topic', () => {
    it('leads the picker', () => {
        expect(data.categories[0].id).toBe('christmas');
    });

    it('has facts and fictions at every level, and extra easy ones', () => {
        for (let level = 1; level <= 10; level++) {
            const at = xmas.filter(q => q.difficultyLevel === level);
            const facts = at.filter(q => q.isFact).length;
            expect(at.length, `level ${level}`).toBeGreaterThanOrEqual(level <= 3 ? 10 : 6);
            expect(facts, `level ${level}`).toBe(at.length / 2);
        }
    });

    it('fits the card', () => {
        expect(xmas.filter(q => q.text.length > 90 || q.explanation.length > 106)).toEqual([]);
    });
});

describe('the Christmas Quiz', () => {
    it('is 25 different questions, each with an answer the question does not give away', () => {
        expect(quiz.questions.length).toBe(25);
        expect(new Set(quiz.questions.map(c => c.q)).size).toBe(25);
        for (const c of [...quiz.questions, quiz.tiebreaker]) {
            expect(c.a.trim().length, c.q).toBeGreaterThan(0);
            expect(c.q.toLowerCase().includes(c.a.toLowerCase()), c.q).toBe(false);
        }
    });
});
