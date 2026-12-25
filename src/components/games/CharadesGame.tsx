import React, { useState, useEffect, useRef, use } from 'react';
import { Button, ScreenHeader } from '../ui/Layout';
import {
    Timer, ThumbsUp, ThumbsDown, ChevronRight, Shuffle, Users, Film, Star, Sparkles, Share2, Gift,
} from 'lucide-react';
import EndScreen from '../ui/EndScreen';
import { generateCharadesWords } from '../../services/geminiService';
import { useContent } from '../../contexts/ContentContext';
import { CHARADES_CATEGORIES } from '../../constants';
import { loadGamesData } from '../../services/LocalGameService';
import { sessionService, shuffle } from '../../services/SessionManager';
import { GameType } from '../../types';
import { useTheme } from '../../contexts/ThemeContext';
import TeamRosterRow from '../ui/TeamRosterRow';
import TimerSetting, { loadTimerPref, saveTimerPref } from '../ui/TimerSetting';
import { shareResultCard } from '../../services/shareCard';
import { statsStore } from '../../services/statsStore';
import { gameNightService } from '../../services/gameNightService';
import { shouldAutoExpandRules } from '../../services/firstPlay';
import { useCountdown } from '../../hooks/useCountdown';
import { hapticLight, hapticSuccess, hapticHeavy } from '../../services/haptics';
import {
    loadCharadesClues, packClues, dealClues, packMenu, MIXED_PACK, CHRISTMAS_PACK,
    type CharadesClueData,
} from '../../services/charadesClues';

// games_data.json is lazy-loaded via LocalGameService (one shared chunk with
// Taboo). The fetch starts as soon as this game chunk loads; use() below
// suspends into the App-level Suspense boundary on first render.
const gamesDataPromise = loadGamesData();

interface Props {
    onExit: () => void;
}

// Per-category tile color. Light values darkened so they read on #EEF4FA.
const TILES_DARK: Record<string, string> = {
    mix_movies:        '#94A3B8',
    family_mix:        '#EFC050',
    bollywood_movies:  '#EC4899',
    hollywood_movies:  '#65B7F0',
};
const TILES_LIGHT: Record<string, string> = {
    mix_movies:        '#475569', // slate-600
    family_mix:        '#B8922F', // Azure gold
    bollywood_movies:  '#C72D7F',
    hollywood_movies:  '#1F77C9',
};

// ---------------------------------------------------------------------------
// Which deck a round is dealt from. The LOOP IS THE SAME either way — card,
// Correct or Skip, next card, until the clock runs out. Only the writing
// differs: CLASSIC is the original short word list in games_data.json, ONE_CLUE
// the richer deck in charades_clues.json. Keep it that way; extra screens
// between the card and the next card were tried and taken back out.
// ---------------------------------------------------------------------------
type Format = 'RAPID' | 'ONE_CLUE';
const FORMAT_KEY = 'charades_format';
const loadFormat = (): Format => {
    try { return localStorage.getItem(FORMAT_KEY) === 'ONE_CLUE' ? 'ONE_CLUE' : 'RAPID'; }
    catch { return 'RAPID'; }
};
const saveFormat = (f: Format) => { try { localStorage.setItem(FORMAT_KEY, f); } catch { /* private mode */ } };

// Icon + accent per One Clue deck — deliberately the same four colours the
// Classic picker uses for the four decks they share; Christmas has its own. Names and blurbs
// come from the JSON so the two can't drift; only presentation lives here (and
// the hex goes through an inline style, so the Tailwind v4 JIT gotcha doesn't
// apply).
const PACK_META: Record<string, { Icon: typeof Sparkles; dark: string; light: string }> = {
    [CHRISTMAS_PACK]: { Icon: Gift, dark: '#34D399', light: '#047857' },
    [MIXED_PACK]: { Icon: Shuffle,  dark: '#94A3B8', light: '#475569' },
    hollywood:    { Icon: Star,     dark: '#65B7F0', light: '#1F77C9' },
    bollywood:    { Icon: Film,     dark: '#EC4899', light: '#C72D7F' },
    general:      { Icon: Users,    dark: '#EFC050', light: '#B8922F' },
};

/** One card on the table. `kind` is only set on the One Clue deck, where it is
 *  the category announced to the room ("Movie", "Saying"). */
interface Card { text: string; kind?: string; }

export const CharadesGame: React.FC<Props> = ({ onExit }) => {
    const gamesDataRaw = use(gamesDataPromise);
    const { theme } = useTheme();
    const TILES_MAP = theme === 'light' ? TILES_LIGHT : TILES_DARK;
    const [words, setWords] = useState<Card[]>([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [loading, setLoading] = useState(false);
    const [gameState, setGameState] = useState<'SETUP' | 'TEAM_INTRO' | 'PLAYING' | 'SUMMARY'>('SETUP');
    const [score, setScore] = useState(0);
    const [duration, setDuration] = useState(() => loadTimerPref('charades_timer'));
    const [category, setCategory] = useState("mix_movies");
    const { prefetchGameContent } = useContent();

    // Team mode is opt-in via TeamRosterRow on the SETUP screen. When teams.length
    // >= 2, the match becomes a sequence of 60s rounds — one per team — with a
    // TEAM_INTRO ("pass the phone") screen between them. teamScores accumulates
    // each team's final round score for the SUMMARY ranking. Empty teams = the
    // original single-round / single-score flow.
    const [teams, setTeams] = useState<string[]>(() => sessionService.getTeams());
    const [currentTeamIndex, setCurrentTeamIndex] = useState(0);
    const [teamScores, setTeamScores] = useState<number[]>([]);
    const [showHowToPlay, setShowHowToPlay] = useState(() => shouldAutoExpandRules('charades'));
    const [sharing, setSharing] = useState(false);
    // Guards the SUMMARY side-effects (stats + game-night report) so they
    // fire exactly once per game end, even across re-renders.
    const recordedRef = useRef(false);

    // --- Deck choice ------------------------------------------------------
    // `category` holds the chosen deck id for WHICHEVER format is live — a
    // games_data category in Classic, a clue pack in One Clue — so the deal,
    // the team rounds, the session dedupe and the summary are one code path
    // rather than two.
    const [format, setFormat] = useState<Format>(loadFormat);
    const [clueData, setClueData] = useState<CharadesClueData | null>(null);
    const [deckError, setDeckError] = useState(false);
    const oneClue = format === 'ONE_CLUE';

    // The deck list has to render before anything is dealt, so the JSON is
    // fetched as soon as the format is flipped rather than on the tile tap.
    // Its own chunk, and never touched at all in Classic.
    useEffect(() => {
        if (!oneClue || clueData || deckError) return;
        // A failed chunk fetch (offline before the service worker has precached
        // it) would otherwise leave the deck list on "Loading…" forever — a
        // spinner is a lie once the request is already dead.
        loadCharadesClues().then(setClueData).catch(() => setDeckError(true));
    }, [oneClue, clueData, deckError]);

    // Flipping decks resets the chosen tile, so a stale id from the other
    // format can never reach the dealer (it would deal an empty round).
    const pickFormat = (f: Format) => {
        hapticLight();
        setFormat(f);
        saveFormat(f);
        setCategory(f === 'ONE_CLUE' ? MIXED_PACK : 'mix_movies');
    };

    // const categories = ["Movies", "Animals", "Actions", "Celebrities", "Objects"]; // Replaced by constant
    const categories = CHARADES_CATEGORIES;

    // Tile tap from SETUP. In team mode, this only stages the category and
    // routes to the TEAM_INTRO screen for the first team; the actual round
    // (word-load + timer start) happens on TEAM_INTRO's Start button. In solo
    // mode, this calls startGame directly to preserve the existing one-tap
    // flow.
    const handleCategoryTap = (cat: string) => {
        if (teams.length >= 2) {
            setCategory(cat);
            setCurrentTeamIndex(0);
            setTeamScores([]);
            setScore(0);
            setGameState('TEAM_INTRO');
        } else {
            startGame(cat);
        }
    };

    /** Cards dealt per round, for either deck. */
    const INITIAL_BATCH_SIZE = 30;

    // Optional `selectedCat` lets a tile tap immediately start with the tapped
    // category (avoids a stale-state read since setCategory is async and the
    // function would otherwise see the previous value).
    const startGame = async (selectedCat?: string) => {
        const cat = selectedCat ?? category;
        if (selectedCat) setCategory(selectedCat);
        setLoading(true);

        // One Clue deals from the second deck and stops there: it is hand
        // authored, offline, and has no AI refill behind it.
        if (oneClue) {
            try {
                const data = clueData ?? await loadCharadesClues();
                if (!clueData) setClueData(data);
                const pool = packClues(data, cat);
                const fresh = sessionService.filterContent(
                    GameType.CHARADES, `oneclue_${cat}`, pool, c => c.t,
                );
                // Session dedupe until the deck is nearly spent, then let it
                // repeat rather than deal a short round.
                const dealt = dealClues(fresh.length >= INITIAL_BATCH_SIZE ? fresh : pool, INITIAL_BATCH_SIZE);
                setWords(dealt.map(c => ({ text: c.t, kind: data.kinds[c.k] })));
            } catch (e) {
                console.error('Failed to load charades clues', e);
                setDeckError(true);
                setLoading(false);
                setGameState('SETUP');
                return;
            }
            setLoading(false);
            setGameState('PLAYING');
            setScore(0);
            setCurrentIndex(0);
            return;
        }

        // Prefetch for background to keep buffer full
        prefetchGameContent('CHARADES', cat);

        try {
            // 1. Get all local words for this category
            const charadesData = (gamesDataRaw as any).games.charades;
            let allLocalWords: string[] = [];

            if (cat === 'mix_movies') {
                // Combine ALL movie categories for the mix
                const hollywood = charadesData.categories.find((c: any) => c.id === 'hollywood_movies')?.items || [];
                const bollywood = charadesData.categories.find((c: any) => c.id === 'bollywood_movies')?.items || [];
                const mixUnique = charadesData.categories.find((c: any) => c.id === 'mix_movies')?.items || [];
                allLocalWords = Array.from(new Set([...hollywood, ...bollywood, ...mixUnique]));
            } else if (cat === 'family_mix') {
                // Combine all family-friendly sub-categories
                const everyday = charadesData.categories.find((c: any) => c.id === 'everyday_actions')?.items || [];
                const house = charadesData.categories.find((c: any) => c.id === 'around_the_house')?.items || [];
                const zoo = charadesData.categories.find((c: any) => c.id === 'the_zoo')?.items || [];
                const familyBase = charadesData.categories.find((c: any) => c.id === 'family_mix')?.items || [];
                allLocalWords = Array.from(new Set([...familyBase, ...everyday, ...house, ...zoo]));
            } else {
                // Standard category behavior
                const categoryData = charadesData.categories.find((c: any) => c.id === cat);
                allLocalWords = categoryData ? categoryData.items : [];
            }

            // 2. Filter used words
            const availableLocal = sessionService.filterContent(
                GameType.CHARADES,
                cat,
                allLocalWords,
                (w) => w
            );

            let selectedWords: string[] = [];

            if (availableLocal.length >= INITIAL_BATCH_SIZE) {
                // Enough local content
                selectedWords = shuffle(availableLocal).slice(0, INITIAL_BATCH_SIZE);
            } else {
                // Not enough local, use what's left + generate
                selectedWords = [...availableLocal];
                const needed = INITIAL_BATCH_SIZE - selectedWords.length;
                try {
                    const generated = await generateCharadesWords(cat, needed);
                    selectedWords = [...selectedWords, ...generated];
                } catch (e) {
                    console.error("Failed to generate charades", e);
                    // Fallback to all local (repeats)
                    selectedWords = [...selectedWords, ...shuffle(allLocalWords).slice(0, needed)];
                }
            }

            if (selectedWords.length > 0) {
                setWords(selectedWords.map(text => ({ text })));
            } else {
                setWords([{ text: 'Error loading words' }, { text: 'Please try again' }]);
            }
        } catch (e) {
            console.error(e);
            setWords([{ text: 'Connection Error' }, { text: 'Check Settings' }]);
        }

        setLoading(false);
        setGameState('PLAYING');
        setScore(0);
        setCurrentIndex(0);
    };

    // End the current team's round. In team mode, push the score onto the
    // tally and either pass the phone to the next team or roll into SUMMARY.
    // In solo mode, just go straight to SUMMARY.
    const endRound = () => {
        if (teams.length >= 2) {
            const tallied = [...teamScores, score];
            setTeamScores(tallied);
            if (currentTeamIndex < teams.length - 1) {
                setCurrentTeamIndex(i => i + 1);
                setGameState('TEAM_INTRO');
                return;
            }
        }
        setGameState('SUMMARY');
    };

    // Round clock — shared deadline-based countdown (no interval drift).
    const { secondsLeft: timeLeft } = useCountdown({
        running: gameState === 'PLAYING',
        durationMs: duration * 1000,
        onExpire: () => { hapticHeavy(); endRound(); },
    });

    // Once per game end: lifetime stats + (in team mode) win credits and the
    // Game Night report. reportResult is a safe no-op when no night is
    // active. The ref resets on leaving SUMMARY so "Play Again" records too.
    useEffect(() => {
        if (gameState !== 'SUMMARY') {
            recordedRef.current = false;
            return;
        }
        if (recordedRef.current) return;
        recordedRef.current = true;
        statsStore.recordPlay('CHARADES');
        if (teamScores.length > 0) {
            const entries = teamScores.map((s, i) => ({ name: teams[i] || `Team ${i + 1}`, score: s }));
            const top = Math.max(...entries.map(e => e.score));
            statsStore.recordWins('CHARADES', entries.filter(e => e.score === top).map(e => e.name));
            gameNightService.reportResult('CHARADES', entries);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [gameState]);

    const handleCorrect = () => {
        hapticSuccess();
        setScore(s => s + 1);
        nextCard();
    };

    const handleSkip = () => {
        hapticLight();
        nextCard();
    };

    const nextCard = async () => {
        // Mark current card as used. The One Clue deck keeps its own used-list
        // so the two decks don't filter each other's content.
        if (words[currentIndex]) {
            sessionService.markAsUsed(
                GameType.CHARADES,
                oneClue ? `oneclue_${category}` : category,
                words[currentIndex].text,
            );
        }

        // Top the buffer up from the AI. Classic deck only — One Clue is hand
        // authored and offline, and simply ends the round when it runs dry.
        if (!oneClue && words.length - currentIndex < 5) {
            try {
                const moreWords = await generateCharadesWords(category, 10);
                setWords(prev => [...prev, ...moreWords.map(text => ({ text }))]);
            } catch (e) {
                console.warn("Background fetch failed", e);
            }
        }

        if (currentIndex < words.length - 1) {
            setCurrentIndex(c => c + 1);
        } else {
            // Word pool exhausted before the timer expired — end this team's
            // round (or the whole match in solo mode).
            endRound();
        }
    };

    if (gameState === 'SETUP') {
        // Slim Row pattern. Charades has no AI custom-vibe deck so no
        // ring/glow tile. Tile color resolves through the theme map.
        const TILE_META: Record<string, { Icon: typeof Sparkles; description: string }> = {
            mix_movies:        { Icon: Shuffle, description: 'Hollywood + Bollywood + arthouse. Pure chaos.' },
            family_mix:        { Icon: Users,   description: 'Wholesome titles only. PG vibes.' },
            bollywood_movies:  { Icon: Film,    description: 'All Hindi cinema. Iconic to underrated.' },
            hollywood_movies:  { Icon: Star,    description: 'American studio + indie. Big-budget energy.' },
        };

        // Loading state — full-screen spinner while words are being fetched.
        if (loading) {
            return (
                <div className="h-full flex flex-col">
                    <ScreenHeader title="Charades" onBack={onExit} onHome={onExit} />
                    <div className="flex-1 flex flex-col items-center justify-center gap-6">
                        <div className="relative">
                            <div className="w-16 h-16 border-4 border-accent/30 border-t-accent rounded-full animate-spin" />
                            <Sparkles className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-accent animate-pulse" size={24} />
                        </div>
                        <p className="text-xl font-bold text-ink">Brewing your words…</p>
                    </div>
                </div>
            );
        }

        return (
            <div className="h-full flex flex-col animate-fade-in">
                <ScreenHeader title="Charades" onBack={onExit} onHome={onExit} />
                <div className="text-center mb-4 -mt-3">
                    <p className="text-3xl mb-1.5 leading-none">🎭</p>
                    <h2 className="text-lg font-serif font-bold text-ink mb-0.5">All mime, <em>no</em> words.</h2>
                    <p className="text-muted text-sm">{duration} seconds to act it out.</p>
                </div>
                {/* Which deck. Same game either way — this only changes which
                    word list the tiles below are dealt from. */}
                <div className="max-w-[340px] mx-auto w-full mb-3">
                    <div className="grid grid-cols-2 gap-1 p-1 bg-surface-alt border border-divider rounded-xl" role="tablist" aria-label="Card deck">
                        {([['RAPID', 'Classic', 'The original cards'], ['ONE_CLUE', 'One Clue', 'Richer clues']] as const).map(([id, label, sub]) => (
                            <button
                                key={id}
                                role="tab"
                                aria-selected={format === id}
                                aria-label={label}
                                onClick={() => pickFormat(id)}
                                className={`rounded-lg py-2 px-2 text-center transition-colors ${
                                    format === id
                                        ? 'bg-app-tint border border-gold/50 shadow-inner'
                                        : 'border border-transparent hover:bg-app-tint/60'
                                }`}
                            >
                                <span className={`block text-sm font-bold leading-tight ${format === id ? 'text-ink' : 'text-muted'}`}>{label}</span>
                                <span className="block text-[10px] text-muted leading-tight">{sub}</span>
                            </button>
                        ))}
                    </div>
                </div>
                <div className="text-center mb-3">
                    <button onClick={() => setShowHowToPlay(!showHowToPlay)} className="text-xs font-bold text-amber-500 border border-amber-500/30 px-3 py-1 bg-surface-alt hover:bg-app-tint transition relative z-10 mx-auto block rounded shadow-lg uppercase">
                        {showHowToPlay ? 'Hide Rules' : 'How To Play'}
                    </button>
                    {showHowToPlay && (
                        <div className="text-left text-xs text-ink-soft bg-black/20 border border-divider p-4 mt-2 relative z-10 space-y-3 font-medium rounded animate-fade-in shadow-inner max-w-[340px] mx-auto">
                            <p><strong className="text-ink">1. GOAL:</strong> One player acts out the word on screen using <strong className="text-amber-500">gestures only</strong> — get your team to guess it.</p>
                            <p><strong className="text-red-500">2. NO TALKING:</strong> No speaking, no mouthing words, no pointing at objects in the room. Mime it out.</p>
                            <p><strong className="text-amber-500">3. THE CLOCK:</strong> Act out as many cards as you can before time runs out. Tap the clock chip above to change the round length, and the deck switch to pick your cards.</p>
                            <p><strong className="text-emerald-500">4. SCORING:</strong> One point per correct guess; skip anything too tough. Add team names to compete head-to-head, or just pass the phone.</p>
                        </div>
                    )}
                </div>
                <div className="flex justify-center items-center gap-2 mb-3 flex-wrap">
                    <TimerSetting duration={duration} onPick={s => { setDuration(s); saveTimerPref('charades_timer', s); }} accent="#EFC050" />
                </div>
                <TeamRosterRow teams={teams} onTeamsChange={setTeams} />
                {oneClue && (
                    <div className="flex-1 overflow-y-auto pb-8">
                        <div className="grid gap-3 max-w-[340px] mx-auto w-full">
                            {deckError ? (
                                <div className="text-center py-8 space-y-3">
                                    <p className="text-muted text-sm">Could not load the One Clue deck.</p>
                                    <Button onClick={() => setDeckError(false)}>Try again</Button>
                                    <button
                                        onClick={() => { setFormat('RAPID'); saveFormat('RAPID'); }}
                                        className="block mx-auto text-xs text-muted underline hover:text-ink"
                                    >
                                        Play Rapid Fire instead
                                    </button>
                                </div>
                            ) : clueData === null ? (
                                <p className="text-center text-muted text-sm py-8">Loading the deck…</p>
                            ) : (
                                packMenu(clueData).map(p => {
                                    const meta = PACK_META[p.id] ?? PACK_META[MIXED_PACK];
                                    const color = theme === 'light' ? meta.light : meta.dark;
                                    const Icon = meta.Icon;
                                    return (
                                        <button
                                            key={p.id}
                                            onClick={() => handleCategoryTap(p.id)}
                                            className="group relative w-full text-left transition-all duration-200 active:scale-[0.99] cursor-pointer"
                                        >
                                            <div className="relative bg-surface-alt backdrop-blur-sm border border-divider hover:bg-app-tint hover:border-ink-soft/40 rounded-xl py-3 px-4 transition-colors overflow-hidden">
                                                <span className="absolute left-0 top-3 bottom-3 w-[3px] rounded-[2px]" style={{ background: color }} />
                                                <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-1/3 h-[2px]" style={{ background: color }} />
                                                <div className="flex items-center gap-3">
                                                    <span className="flex-shrink-0" style={{ color }}><Icon size={16} /></span>
                                                    <div className="flex-1 min-w-0">
                                                        <h3 className="text-base font-bold text-ink leading-tight truncate">{p.name}</h3>
                                                        <p className="text-xs text-muted leading-snug truncate">{p.description}</p>
                                                    </div>
                                                    <ChevronRight size={16} className="text-muted group-hover:text-ink transition-colors flex-shrink-0" />
                                                </div>
                                            </div>
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </div>
                )}
                {!oneClue && (
                <div className="flex-1 overflow-y-auto pb-8">
                    <div className="grid gap-3 max-w-[340px] mx-auto w-full">
                        {categories.map(c => {
                            const meta = TILE_META[c.id] || { Icon: Sparkles, description: '' };
                            const color = TILES_MAP[c.id] || '#94A3B8';
                            const Icon = meta.Icon;
                            return (
                                <button
                                    key={c.id}
                                    onClick={() => handleCategoryTap(c.id)}
                                    className="group relative w-full text-left transition-all duration-200 active:scale-[0.99] cursor-pointer"
                                >
                                    <div className="relative bg-surface-alt backdrop-blur-sm border border-divider hover:bg-app-tint hover:border-ink-soft/40 rounded-xl py-3 px-4 transition-colors overflow-hidden">
                                        <span
                                            className="absolute left-0 top-3 bottom-3 w-[3px] rounded-[2px]"
                                            style={{ background: color }}
                                        />
                                        <span
                                            className="absolute bottom-0 left-1/2 -translate-x-1/2 w-1/3 h-[2px]"
                                            style={{ background: color }}
                                        />
                                        <div className="flex items-center gap-3">
                                            <span className="flex-shrink-0" style={{ color }}>
                                                <Icon size={16} />
                                            </span>
                                            <div className="flex-1 min-w-0">
                                                <h3 className="text-base font-bold text-ink leading-tight truncate">{c.label}</h3>
                                                <p className="text-xs text-muted leading-snug truncate">{meta.description}</p>
                                            </div>
                                            <ChevronRight size={16} className="text-muted group-hover:text-ink transition-colors flex-shrink-0" />
                                        </div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>
                )}
            </div>
        );
    }

    if (gameState === 'TEAM_INTRO') {
        const upName = teams[currentTeamIndex] || `Team ${currentTeamIndex + 1}`;
        const isFirst = currentTeamIndex === 0;
        return (
            <div className="h-full flex flex-col">
                <ScreenHeader
                    title={isFirst ? 'Charades' : `Round ${currentTeamIndex + 1} of ${teams.length}`}
                    onBack={() => setGameState('SETUP')}
                    onHome={onExit}
                    confirmOnExit
                />
                <div className="flex-1 flex flex-col items-center justify-center space-y-8 animate-slide-up px-4">
                    <div className="text-center">
                        <p className="text-sm uppercase tracking-[0.18em] text-muted mb-3">Up next</p>
                        <h2 className="text-5xl font-black text-ink">{upName}</h2>
                    </div>
                    {!isFirst && (
                        <div className="bg-surface-alt border border-divider rounded-xl px-4 py-3 max-w-[280px] w-full">
                            <p className="text-xs uppercase tracking-wider text-muted mb-1.5 text-center">Standings</p>
                            <div className="space-y-1">
                                {teamScores.map((s, i) => (
                                    <div key={i} className="flex justify-between text-sm">
                                        <span className="text-ink-soft truncate">{teams[i] || `Team ${i + 1}`}</span>
                                        <span className="font-bold text-ink ml-3">{s}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                    <p className="text-muted text-sm text-center max-w-[280px]">
                        Pass the phone. 60-second round — act them out silently.
                    </p>
                    <Button onClick={() => startGame(category)} fullWidth className="h-14 text-lg">
                        Start {upName}'s Round
                    </Button>
                </div>
            </div>
        );
    }

    if (gameState === 'SUMMARY') {
        const inTeamMode = teamScores.length > 0;
        const ranked = inTeamMode
            ? teamScores
                .map((s, i) => ({ name: teams[i] || `Team ${i + 1}`, score: s }))
                .sort((a, b) => b.score - a.score)
            : [];
        const winner = ranked[0];
        const tiedTop = inTeamMode && ranked.filter(r => r.score === winner.score).length > 1;
        const catLabel = oneClue
            ? (packMenu(clueData ?? { version: 0, kinds: {} as never, packs: [] })
                .find(p => p.id === category)?.name ?? category)
            : (categories.find(c => c.id === category)?.label ?? category);
        const handleShare = async () => {
            if (sharing) return;
            setSharing(true);
            await shareResultCard({
                gameTitle: 'Charades',
                accent: TILES_MAP[category] || '#F59E0B',
                emoji: '🎭',
                heading: inTeamMode
                    ? (tiedTop ? 'Tie at the top!' : `${winner.name} wins!`)
                    : `${score} acted out!`,
                sub: `${catLabel} · ${duration}s ${inTeamMode ? 'rounds' : 'round'}`,
                tagline: 'Act it out — not a single word allowed',
                context: `Score = cards guessed before the ${duration}s timer`,
                challenge: inTeamMode
                    ? (tiedTop ? 'Someone has to break this tie…' : `Think your team can beat ${winner.name}?`)
                    : `Can your crew beat ${score}?`,
                rows: inTeamMode
                    ? ranked.map(r => ({ label: r.name, value: `${r.score}`, highlight: r.score === winner.score }))
                    : undefined,
            });
            setSharing(false);
        };
        const shareButton = (
            <button
                onClick={handleShare}
                disabled={sharing}
                className="w-full py-3 px-6 bg-transparent border-2 border-gold/60 text-gold hover:bg-gold/10 rounded-xl font-bold transition-colors active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
                <Share2 size={18} /> Share Result
            </button>
        );
        if (inTeamMode) {
            return (
                <EndScreen
                    title="Game Over"
                    onBack={() => setGameState('SETUP')}
                    onHome={onExit}
                    heading="Time's Up!"
                    accent="theme"
                    entries={ranked}
                    winnerText={() => 'takes it.'}
                    footerExtra={shareButton}
                    onPlayAgain={() => setGameState('SETUP')}
                    exitLabel="Exit"
                    onExit={onExit}
                />
            );
        }
        return (
            <div className="h-full flex flex-col">
                <ScreenHeader title="Game Over" onBack={() => setGameState('SETUP')} onHome={onExit} />
                <div className="flex-1 flex flex-col items-center justify-center space-y-8 animate-slide-up">
                    <div className="text-center">
                        <h2 className="text-4xl font-bold mb-2 text-ink">Time's Up!</h2>
                        <p className="text-muted">You got</p>
                    </div>
                    <div className="text-8xl font-black text-accent">
                        {score}
                    </div>
                    <div className="flex flex-col gap-3 w-full">
                        <button
                            onClick={handleShare}
                            disabled={sharing}
                            className="w-full py-3 px-6 bg-transparent border-2 border-gold/60 text-gold hover:bg-gold/10 rounded-xl font-bold transition-colors active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <Share2 size={18} /> Share Result
                        </button>
                        <Button onClick={() => setGameState('SETUP')} fullWidth>Play Again</Button>
                        <Button onClick={onExit} variant="secondary" fullWidth>Exit</Button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="h-full flex flex-col">
            <ScreenHeader title="Charades" onBack={() => setGameState('SETUP')} onHome={onExit} confirmOnExit />

            <div className="grid grid-cols-3 items-center mb-6">
                <div />
                <div className="flex justify-center">
                    <div className="flex items-center gap-2 bg-surface border border-divider px-4 py-2 rounded-full shadow-lg">
                        <Timer size={18} className={timeLeft < 10 ? 'text-red-500 animate-pulse' : 'text-party-accent'} />
                        <span className={`font-mono font-bold text-xl ${timeLeft < 10 ? 'text-red-500' : 'text-ink'}`}>{timeLeft}</span>
                    </div>
                </div>
                <div className="font-bold text-ink flex justify-end text-right">
                    {teams.length >= 2
                        ? <div className="flex flex-col items-end leading-tight">
                            <span className="text-[10px] uppercase tracking-wider text-muted truncate max-w-[80px]">{teams[currentTeamIndex] || `Team ${currentTeamIndex + 1}`}</span>
                            <span className="text-xl">{score}</span>
                          </div>
                        : <span className="text-xl">{score}</span>
                    }
                </div>
            </div>

            <div className="flex-1 flex items-center justify-center perspective-1000">
                {/* Card body — MLT play-screen style. Charades brand color is gold,
                    so blob + pill + footer pull from the gold token (var(--c-gold)
                    → #EFC050 dark / #B8922F light). */}
                <div
                    className="w-full aspect-[3/4] max-h-[340px] bg-surface border border-divider rounded-[22px] p-6 flex flex-col relative overflow-hidden"
                    style={{ boxShadow: 'var(--shadow-card)' }}
                >
                    <div
                        className="absolute -top-[60px] -right-[60px] w-[160px] h-[160px] rounded-full pointer-events-none"
                        style={{ background: 'var(--c-gold-soft)' }}
                    />
                    <div
                        className="self-start text-[10.5px] font-bold uppercase tracking-[0.12em] px-2.5 py-1 rounded-md relative z-10"
                        style={{ background: 'var(--c-gold-soft)', color: 'var(--c-gold)' }}
                    >
                        {words[currentIndex]?.kind ?? 'Charades'}
                    </div>
                    <div className="flex-1 flex items-center justify-center relative z-10">
                        <h2 className={`font-serif font-bold leading-[1.15] tracking-[-0.015em] text-ink text-center break-words animate-slide-up ${
                            (words[currentIndex]?.text.length ?? 0) > 44 ? 'text-[24px]'
                                : (words[currentIndex]?.text.length ?? 0) > 24 ? 'text-[30px]' : 'text-[36px]'
                        }`}>
                            {words[currentIndex]?.text}
                        </h2>
                    </div>
                    <div className="text-[11px] text-muted flex items-center justify-between relative z-10">
                        <span>Act it out silently.</span>
                        <span className="font-serif italic text-[12px]" style={{ color: 'var(--c-gold)' }}>PartySpark</span>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mt-8">
                <button onClick={handleSkip} className="h-24 rounded-xl font-bold text-rose-600 bg-transparent border-2 border-rose-500/60 hover:bg-rose-500/10 hover:border-rose-500 transition-colors active:scale-95 flex flex-col items-center justify-center gap-2">
                    <ThumbsDown size={32} />
                    <span>Skip</span>
                </button>
                <button onClick={handleCorrect} className="h-24 rounded-xl font-bold text-emerald-600 bg-transparent border-2 border-emerald-500/60 hover:bg-emerald-500/10 hover:border-emerald-500 transition-colors active:scale-95 flex flex-col items-center justify-center gap-2">
                    <ThumbsUp size={32} />
                    <span>Correct</span>
                </button>
            </div>
        </div>
    );
};
