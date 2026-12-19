import React, { useEffect, useState, use } from 'react';
import { ScreenHeader, Button } from '../ui/Layout';
import { Lightbulb, ChevronRight, Eye, Check, X, Volume2, Share2, Shuffle, ArrowRight } from 'lucide-react';
import EndScreen from '../ui/EndScreen';
import TeamRosterRow from '../ui/TeamRosterRow';
import { sessionService } from '../../services/SessionManager';
import { dealRiddles, pointsFor, type Riddle, type RiddleDeck } from '../../services/riddleEngine';
import { GameType } from '../../types';
import { unlockAudio, playDing } from '../../services/audio';
import { hapticLight, hapticSuccess } from '../../services/haptics';
import { shareResultCard } from '../../services/shareCard';
import { statsStore } from '../../services/statsStore';
import { gameNightService } from '../../services/gameNightService';
import { shouldAutoExpandRules } from '../../services/firstPlay';

// Riddle Me This — read a riddle, think, take a hint if you're stuck, reveal.
// Offline: the riddles live in src/data/riddles.json (dynamic import, so they
// code-split out of this chunk). Two ways to play, chosen by the roster alone:
//   - no names (or one): TOGETHER — solo or the whole family shouting, rounds
//     of 10, one shared "cracked" count;
//   - 2+ names: TURNS — each riddle belongs to one player; cracked without a
//     hint 2 points, with a hint 1, missed 0. RIDDLES_EACH per player.
// No timer, on purpose: the thinking IS the game, and it's built to be played
// with a young child, for whom a buzzer turns a puzzle into a panic.
const riddlesPromise = import('../../data/riddles.json').then(m => m.default);

interface Props { onExit: () => void }

type GameState = 'SETUP' | 'PLAY' | 'ROUND_END' | 'END';
type Outcome = { riddle: Riddle; got: boolean; hinted: boolean; player: number | null };

const ROUND_TOGETHER = 10;
const RIDDLES_EACH = 4;
const MAX_PLAYERS = 6;
const MIX_ID = 'mix';
const MIX_COLOR = '#14B8A6';
const ACCENT = '#14B8A6';
// Every riddle id is unique across decks, so ONE dedupe bucket serves every
// deck and Mix alike: a riddle seen in Mix won't come back in its own deck.
const SEEN_BUCKET = 'all';

const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;
const stopSpeaking = () => { if (canSpeak()) window.speechSynthesis.cancel(); };
const speak = (text: string) => {
    if (!canSpeak()) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.92;
    window.speechSynthesis.speak(u);
};

const DeckTile: React.FC<{ title: string; tagline: string; color: string; count: number; icon?: React.ReactNode; onClick: () => void }> = ({ title, tagline, color, count, icon, onClick }) => (
    <button onClick={onClick} className="group relative w-full text-left transition-all duration-200 active:scale-[0.99] cursor-pointer">
        <div className="relative bg-surface-alt backdrop-blur-sm border border-divider hover:bg-app-tint hover:border-ink-soft/40 rounded-xl py-3 px-4 transition-colors overflow-hidden">
            <span className="absolute left-0 top-3 bottom-3 w-[3px] rounded-[2px]" style={{ background: color }} />
            <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-1/3 h-[2px]" style={{ background: color }} />
            <div className="flex items-center gap-3">
                <span className="flex-shrink-0" style={{ color }}>{icon ?? <Lightbulb size={16} />}</span>
                <div className="flex-1 min-w-0">
                    <h3 className="text-base font-bold text-ink leading-tight">{title}</h3>
                    <p className="text-xs text-muted leading-snug truncate">{tagline} · {count}</p>
                </div>
                <ChevronRight size={16} className="text-muted group-hover:text-ink transition-colors flex-shrink-0" />
            </div>
        </div>
    </button>
);

const verdictFor = (got: number, total: number) => {
    const pct = total ? got / total : 0;
    if (pct === 1) return 'Every single one. Riddle royalty.';
    if (pct >= 0.8) return 'Seriously sharp brains.';
    if (pct >= 0.5) return 'More cracked than not. Nice.';
    if (pct > 0) return 'Tricky lot, those. Go again?';
    return 'Those riddles won this time. Rematch?';
};

export const RiddleGame: React.FC<Props> = ({ onExit }) => {
    const DECKS = (use(riddlesPromise) as unknown as { decks: RiddleDeck[] }).decks;
    const [gameState, setGameState] = useState<GameState>('SETUP');
    const [showRules, setShowRules] = useState(() => shouldAutoExpandRules('riddle_me_this'));
    const [players, setPlayers] = useState<string[]>(() => sessionService.getTeams().slice(0, MAX_PLAYERS));
    const [deckId, setDeckId] = useState<string>('kids');
    const [queue, setQueue] = useState<Riddle[]>([]);
    const [idx, setIdx] = useState(0);
    const [hinted, setHinted] = useState(false);
    const [revealed, setRevealed] = useState(false);
    const [outcomes, setOutcomes] = useState<Outcome[]>([]);
    const [roster, setRoster] = useState<string[]>([]);   // frozen at deal time
    const [sharing, setSharing] = useState(false);
    const speechOk = canSpeak();

    useEffect(() => () => stopSpeaking(), []);

    const turns = roster.length >= 2;
    const deck = DECKS.find(d => d.id === deckId);
    const deckName = deckId === MIX_ID ? 'Mix it up' : deck?.name ?? '';
    const deckColor = deckId === MIX_ID ? MIX_COLOR : deck?.color ?? ACCENT;
    const riddle = queue[idx];
    const seat = turns ? idx % roster.length : null;

    const scores = roster.map((name, i) => ({
        name,
        score: outcomes.filter(o => o.player === i).reduce((s, o) => s + pointsFor(o.got, o.hinted), 0),
        cracked: outcomes.filter(o => o.player === i && o.got).length,
    }));
    const crackedCount = outcomes.filter(o => o.got).length;

    const deal = (id: string) => {
        unlockAudio();
        stopSpeaking();
        const names = players.map(p => p.trim()).filter(Boolean).slice(0, MAX_PLAYERS);
        const pool = id === MIX_ID ? DECKS.flatMap(d => d.items) : DECKS.find(d => d.id === id)?.items ?? [];
        const count = names.length >= 2 ? names.length * RIDDLES_EACH : ROUND_TOGETHER;
        const q = dealRiddles(pool, count, rid => sessionService.isUsed(GameType.RIDDLE_ME_THIS, SEEN_BUCKET, rid));
        if (q[0]) sessionService.markAsUsed(GameType.RIDDLE_ME_THIS, SEEN_BUCKET, q[0].id);
        setRoster(names);
        setDeckId(id);
        setQueue(q);
        setIdx(0);
        setHinted(false);
        setRevealed(false);
        setOutcomes([]);
        setGameState('PLAY');
    };

    const handleHint = () => { if (revealed) return; hapticLight(); setHinted(true); };
    const handleReveal = () => { hapticLight(); stopSpeaking(); setRevealed(true); };

    const finishRound = (all: Outcome[]) => {
        statsStore.recordPlay(GameType.RIDDLE_ME_THIS);
        if (turns) {
            const final = roster.map((name, i) => ({
                name,
                score: all.filter(o => o.player === i).reduce((s, o) => s + pointsFor(o.got, o.hinted), 0),
            }));
            const top = Math.max(...final.map(f => f.score));
            if (top > 0) statsStore.recordWins(GameType.RIDDLE_ME_THIS, final.filter(f => f.score === top).map(f => f.name));
            gameNightService.reportResult(GameType.RIDDLE_ME_THIS, final);
            setGameState('END');
        } else {
            setGameState('ROUND_END');
        }
    };

    const handleVerdict = (got: boolean) => {
        if (!riddle || !revealed) return;
        if (got) { playDing(); hapticSuccess(); } else { hapticLight(); }
        stopSpeaking();
        const next = [...outcomes, { riddle, got, hinted, player: seat }];
        setOutcomes(next);
        const ni = idx + 1;
        if (ni >= queue.length) { finishRound(next); return; }
        sessionService.markAsUsed(GameType.RIDDLE_ME_THIS, SEEN_BUCKET, queue[ni].id);
        setIdx(ni);
        setHinted(false);
        setRevealed(false);
    };

    const handleRead = () => {
        if (!riddle) return;
        if (revealed) speak(`The answer is: ${riddle.a}. ${riddle.why ?? ''}`);
        else if (hinted) speak(`${riddle.q} Here's a hint: ${riddle.hint}`);
        else speak(riddle.q);
    };

    const handleShare = async () => {
        if (sharing) return;
        setSharing(true);
        if (turns) {
            const ranked = [...scores].sort((a, b) => b.score - a.score);
            const top = ranked[0];
            const tied = ranked.filter(r => r.score === top.score).length > 1;
            await shareResultCard({
                gameTitle: 'Riddle Me This',
                accent: ACCENT,
                emoji: '💡',
                heading: tied ? "It's a tie!" : `${top.name} wins!`,
                sub: `${deckName} · ${RIDDLES_EACH} riddles each`,
                tagline: 'Riddles for the whole family',
                context: '2 points for a riddle cracked, 1 if you needed the hint',
                challenge: tied ? 'Someone has to break this tie…' : `Can you out-riddle ${top.name}?`,
                rows: ranked.map(s => ({ label: s.name, value: `${s.score} pts`, highlight: s.score === top.score })),
            });
        } else {
            await shareResultCard({
                gameTitle: 'Riddle Me This',
                accent: ACCENT,
                emoji: '💡',
                heading: `${crackedCount} of ${queue.length} cracked`,
                sub: deckName,
                tagline: 'Riddles for the whole family',
                challenge: `Can you crack more than ${crackedCount}?`,
            });
        }
        setSharing(false);
    };

    const backToSetup = () => { stopSpeaking(); setGameState('SETUP'); };

    // ---- SETUP: rules, optional names, deck tiles (a tap deals and starts) ----
    if (gameState === 'SETUP') {
        const named = players.filter(p => p.trim()).length >= 2;
        const allCount = DECKS.reduce((n, d) => n + d.items.length, 0);
        return (
            <div className="h-full flex flex-col animate-fade-in">
                <ScreenHeader title="Riddle Me This" onBack={onExit} onHome={onExit} />
                <div className="text-center mb-3 -mt-3">
                    <p className="text-2xl mb-1 leading-none">💡</p>
                    <h2 className="text-base font-serif font-bold text-ink">What has hands but can't clap?</h2>
                    <p className="text-muted text-xs mt-0.5">Think it through, take a hint if you're stuck, then reveal.</p>
                </div>
                <div className="text-center mb-3">
                    <button onClick={() => setShowRules(!showRules)} className="text-xs font-bold text-teal-500 border border-teal-500/30 px-3 py-1 bg-surface-alt hover:bg-app-tint transition mx-auto block rounded shadow-lg uppercase">
                        {showRules ? 'Hide Rules' : 'How To Play'}
                    </button>
                    {showRules && (
                        <div className="text-left text-xs text-ink-soft bg-black/20 border border-divider p-4 mt-2 space-y-3 font-medium rounded animate-fade-in shadow-inner max-w-[340px] mx-auto">
                            <p><strong className="text-ink">1. READ IT OUT:</strong> One person reads the riddle (or tap the speaker and the phone reads it). No timer, so take your time.</p>
                            <p><strong className="text-amber-500">2. STUCK?</strong> Tap <strong>Hint</strong> for a nudge. Then reveal the answer and say honestly whether you got it.</p>
                            <p><strong className="text-teal-500">3. TOGETHER:</strong> No names? Play solo or shout answers as a family, 10 riddles a round.</p>
                            <p><strong className="text-violet-500">4. TAKE TURNS:</strong> Add 2+ names and each riddle goes to one player: 2 points for cracking it, 1 if you used the hint.</p>
                        </div>
                    )}
                </div>
                <TeamRosterRow teams={players} onTeamsChange={setPlayers} noun="Player" max={MAX_PLAYERS} />
                <p className="text-center text-[11px] text-muted mb-3">
                    {named ? `Taking turns · ${RIDDLES_EACH} riddles each` : `Together · ${ROUND_TOGETHER} riddles a round`}
                </p>
                <div className="flex-1 overflow-y-auto pb-8">
                    <div className="grid gap-3 max-w-[340px] mx-auto w-full">
                        {DECKS.map(d => (
                            <DeckTile key={d.id} title={d.name} tagline={d.tagline} color={d.color} count={d.items.length} onClick={() => deal(d.id)} />
                        ))}
                        <DeckTile title="Mix it up" tagline="All three decks shuffled" color={MIX_COLOR} count={allCount} icon={<Shuffle size={16} />} onClick={() => deal(MIX_ID)} />
                    </div>
                </div>
            </div>
        );
    }

    // ---- PLAY ----
    if (gameState === 'PLAY' && riddle) {
        const name = seat !== null ? roster[seat] : null;
        return (
            <div className="h-full flex flex-col">
                <ScreenHeader title="Riddle Me This" onBack={backToSetup} onHome={onExit} confirmOnExit />
                <div className="flex-1 flex flex-col px-2 pb-4">
                    <div className="text-center mb-3 min-h-[28px]">
                        {name
                            ? <p className="text-sm text-muted"><span className="font-serif font-bold text-xl text-ink">{name}</span>'s riddle</p>
                            : <p className="text-[11px] uppercase tracking-[0.18em] text-muted">{deckName} · together</p>}
                    </div>

                    <div className="flex-1 flex items-center justify-center w-full">
                        <div className="w-full max-w-sm">
                            <div
                                className="w-full min-h-[380px] bg-surface border border-divider rounded-[22px] p-6 flex flex-col relative overflow-hidden"
                                style={{ boxShadow: 'var(--shadow-card)' }}
                            >
                                <div className="absolute -top-[60px] -right-[60px] w-[170px] h-[170px] rounded-full pointer-events-none" style={{ background: `${deckColor}2E` }} />
                                <div className="absolute -bottom-[80px] -left-[50px] w-[150px] h-[150px] rounded-full pointer-events-none" style={{ background: `${deckColor}14` }} />
                                <div className="flex items-center justify-between relative z-10">
                                    <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] px-2.5 py-1 rounded-md" style={{ background: `${deckColor}26`, color: deckColor }}>
                                        Riddle {idx + 1} of {queue.length}
                                    </span>
                                    {speechOk && (
                                        <button onClick={handleRead} aria-label="Read it aloud" className="p-2 rounded-full bg-surface-alt border border-divider text-ink-soft hover:text-ink hover:bg-app-tint transition-colors">
                                            <Volume2 size={16} />
                                        </button>
                                    )}
                                </div>

                                <div className="flex-1 flex flex-col items-center justify-center gap-4 relative z-10 py-4">
                                    <p key={riddle.id} data-testid="riddle-q" className="font-serif font-semibold text-[26px] leading-[1.3] tracking-[-0.01em] text-center text-ink animate-slide-up">
                                        {riddle.q}
                                    </p>
                                    {hinted && !revealed && (
                                        <div data-testid="riddle-hint" className="w-full rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-center animate-slide-up">
                                            <p className="text-[10px] uppercase tracking-[0.18em] text-amber-600 font-bold mb-0.5">Hint</p>
                                            <p className="text-sm text-ink">{riddle.hint}</p>
                                        </div>
                                    )}
                                    {revealed && (
                                        <div className="text-center animate-slide-up">
                                            <div className="w-16 h-px bg-divider mx-auto mb-3" />
                                            <p className="text-[10px] uppercase tracking-[0.2em] text-muted mb-1">The answer</p>
                                            <p data-testid="riddle-a" className="font-serif font-black text-[28px] leading-tight" style={{ color: deckColor }}>{riddle.a}</p>
                                            {riddle.why && <p className="text-sm text-ink-soft mt-2 max-w-[280px] mx-auto">{riddle.why}</p>}
                                        </div>
                                    )}
                                </div>

                                <div className="text-[11px] text-muted flex items-center justify-between relative z-10">
                                    <span className="flex items-baseline gap-1.5">
                                        <span className="font-serif font-black text-xl tabular-nums leading-none" style={{ color: deckColor }}>{crackedCount}</span>
                                        <span>cracked</span>
                                    </span>
                                    <span className="font-serif italic text-[12px]" style={{ color: deckColor }}>PartySpark</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="w-full max-w-sm mx-auto mt-5">
                        {revealed ? (
                            <div className="flex gap-3">
                                <button
                                    onClick={() => handleVerdict(false)}
                                    className="flex-1 py-4 rounded-xl font-bold text-base text-rose-600 bg-transparent border-2 border-rose-500/60 hover:bg-rose-500/10 hover:border-rose-500 transition-colors active:scale-95 flex items-center justify-center gap-2"
                                >
                                    <X size={18} /> Missed it
                                </button>
                                <button
                                    onClick={() => handleVerdict(true)}
                                    className="flex-1 py-4 rounded-xl font-bold text-base text-emerald-600 bg-transparent border-2 border-emerald-500/60 hover:bg-emerald-500/10 hover:border-emerald-500 transition-colors active:scale-95 flex items-center justify-center gap-2"
                                >
                                    <Check size={18} /> Got it{turns ? ` +${hinted ? 1 : 2}` : ''}
                                </button>
                            </div>
                        ) : (
                            <div className="grid grid-cols-[1fr_1.6fr] gap-2.5">
                                <button
                                    onClick={handleHint}
                                    disabled={hinted}
                                    className="h-14 rounded-2xl font-bold text-sm text-amber-600 bg-transparent border-2 border-amber-500/50 hover:bg-amber-500/10 transition-colors disabled:opacity-40 flex items-center justify-center gap-1.5"
                                >
                                    <Lightbulb size={16} /> {hinted ? 'Hint used' : turns ? 'Hint (−1)' : 'Hint'}
                                </button>
                                <Button onClick={handleReveal} className="h-14 text-lg">
                                    <Eye size={20} className="inline mr-2" /> Reveal
                                </Button>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    // ---- ROUND_END (together) ----
    if (gameState === 'ROUND_END') {
        const missed = outcomes.filter(o => !o.got);
        const hints = outcomes.filter(o => o.hinted).length;
        return (
            <div className="h-full flex flex-col animate-fade-in">
                <ScreenHeader title="Round Over" onBack={backToSetup} onHome={onExit} />
                <div className="flex-1 overflow-y-auto pb-6 px-2">
                    <div className="text-center mb-5">
                        <p className="text-5xl mb-2">💡</p>
                        <p className="text-xs uppercase tracking-[0.18em] text-muted mb-1">{deckName}</p>
                        <div className="flex items-baseline justify-center gap-2">
                            <span data-testid="riddle-cracked" className="font-serif font-black text-6xl tabular-nums" style={{ color: deckColor }}>{crackedCount}</span>
                            <span className="text-lg text-muted">of {outcomes.length} cracked</span>
                        </div>
                        <p className="text-ink font-semibold mt-2">{verdictFor(crackedCount, outcomes.length)}</p>
                        {hints > 0 && <p className="text-xs text-muted mt-1">{hints} hint{hints === 1 ? '' : 's'} used</p>}
                    </div>
                    {missed.length > 0 && (
                        <div className="max-w-sm mx-auto mb-5">
                            <p className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2">The ones that got away</p>
                            <div className="space-y-2">
                                {missed.map(o => (
                                    <div key={o.riddle.id} className="bg-surface-alt border border-divider rounded-xl px-4 py-3">
                                        <p className="text-sm text-ink-soft">{o.riddle.q}</p>
                                        <p className="text-sm font-bold mt-1" style={{ color: deckColor }}>{o.riddle.a}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                    <div className="max-w-sm mx-auto space-y-3">
                        <Button onClick={() => deal(deckId)} fullWidth className="h-14 text-lg">
                            Ten more <ArrowRight className="inline ml-2" size={20} />
                        </Button>
                        <button
                            onClick={handleShare}
                            disabled={sharing}
                            className="w-full py-3 px-6 bg-transparent border-2 border-gold/60 text-gold hover:bg-gold/10 rounded-xl font-bold transition-colors active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                            <Share2 size={18} /> Share Result
                        </button>
                        <button onClick={backToSetup} className="w-full py-3 rounded-xl font-bold text-ink-soft bg-surface-alt border border-divider hover:bg-app-tint transition-colors">
                            Change deck
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // ---- END (turns) ----
    if (gameState === 'END') {
        return (
            <EndScreen
                title="Final Scores"
                onBack={backToSetup}
                onHome={onExit}
                accent="theme"
                entries={scores.map(s => ({
                    name: s.name,
                    score: s.score,
                    expand: (
                        <p className="px-4 pb-3 text-xs text-muted">
                            Cracked {s.cracked} of {RIDDLES_EACH}
                        </p>
                    ),
                }))}
                winnerText={top => `wins with ${top.score} point${top.score === 1 ? '' : 's'}.`}
                footerExtra={(
                    <button
                        onClick={handleShare}
                        disabled={sharing}
                        className="w-full py-3 px-6 bg-transparent border-2 border-gold/60 text-gold hover:bg-gold/10 rounded-xl font-bold transition-colors active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                        <Share2 size={18} /> Share Result
                    </button>
                )}
                onPlayAgain={() => deal(deckId)}
                onExit={onExit}
            />
        );
    }

    return null;
};
