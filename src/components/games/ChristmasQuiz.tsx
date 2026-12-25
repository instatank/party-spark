import React, { use, useState } from 'react';
import { ArrowLeft, ArrowRight, Eye } from 'lucide-react';
import { Card, ScreenHeader, Button } from '../ui/Layout';
import { hapticLight } from '../../services/haptics';

// A quiz master's card stack, reached from Fact or Fiction. One person holds
// the phone and reads aloud; teams answer out loud or on paper and somebody
// keeps score. No clock, no input and no scoring on purpose.
interface QuizCard { q: string; a: string; note?: string; }

const quizPromise = import('../../data/christmas_quiz.json')
    .then(m => m.default as { questions: QuizCard[]; tiebreaker: QuizCard });

// The place is saved so a locked phone or a pause for pudding doesn't lose it.
const PLACE_KEY = 'christmas_quiz_place';
const loadPlace = (max: number) => {
    try {
        const n = Number(localStorage.getItem(PLACE_KEY));
        return Number.isInteger(n) && n > 0 && n <= max ? n : 0;
    } catch { return 0; }
};
const savePlace = (n: number) => { try { localStorage.setItem(PLACE_KEY, String(n)); } catch { /* private mode */ } };

export const ChristmasQuiz: React.FC<{ onBack: () => void; onHome: () => void }> = ({ onBack, onHome }) => {
    const { questions, tiebreaker } = use(quizPromise);
    const cards = [...questions, tiebreaker];
    const last = cards.length - 1;
    const [index, setIndex] = useState(() => loadPlace(last));
    const [shown, setShown] = useState(false);
    const card = cards[index];

    const go = (n: number) => { hapticLight(); setIndex(n); savePlace(n); setShown(false); };

    return (
        <div className="flex flex-col h-full animate-fade-in relative z-10">
            <ScreenHeader title="Christmas Quiz" onBack={onBack} onHome={onHome} />
            <Card className="flex-1 flex flex-col p-6 text-center">
                <p className="text-xs uppercase tracking-[0.18em] text-muted">
                    🎄 {index === last ? 'Tie-breaker' : `Question ${index + 1} of ${questions.length}`}
                </p>
                <div className="flex-1 flex flex-col items-center justify-center gap-6 py-6">
                    <h2 className="text-2xl font-serif font-bold text-ink leading-snug">{card.q}</h2>
                    {shown ? (
                        <div className="w-full bg-surface-alt border border-emerald-500/60 rounded-xl px-4 py-4 animate-fade-in">
                            <p className="text-xs uppercase tracking-wider text-muted mb-1">Answer</p>
                            <p className="text-xl font-bold text-ink">{card.a}</p>
                            {card.note && <p className="text-sm text-muted mt-2">{card.note}</p>}
                        </div>
                    ) : (
                        <button
                            onClick={() => { hapticLight(); setShown(true); }}
                            className="w-full py-4 bg-transparent border-2 border-emerald-500/60 text-emerald-600 hover:bg-emerald-500/10 rounded-xl font-bold transition-colors flex items-center justify-center gap-2"
                        >
                            <Eye size={18} /> Show answer
                        </button>
                    )}
                </div>
                <div className="grid grid-cols-[auto_1fr] gap-3">
                    <button
                        onClick={() => go(index - 1)}
                        disabled={index === 0}
                        aria-label="Previous question"
                        className="px-5 rounded-xl border border-divider bg-surface-alt text-ink disabled:opacity-30"
                    >
                        <ArrowLeft size={18} />
                    </button>
                    <Button onClick={() => go(index === last ? 0 : index + 1)} className="w-full flex items-center justify-center gap-2">
                        {index === last ? 'Start again' : index === last - 1 ? 'Tie-breaker' : 'Next question'} <ArrowRight size={18} />
                    </Button>
                </div>
                {index > 0 && index < last && (
                    <button onClick={() => go(0)} className="mt-3 text-xs text-muted underline">Back to question 1</button>
                )}
            </Card>
        </div>
    );
};
