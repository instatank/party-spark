# LEARNINGS — PartySpark friction ledger

Concept cards appended by `/wrap`. One card per friction, not per session — zero is a valid count.
Format + method: `playbook/LEARNING_METHOD.md` in `instatank/time-tracker`.

### 2026-06-01 — Gemini 2.0-flash retired and silently killed ALL text generation in production
- What happened: Google shut down `gemini-2.0-flash-001` on its own schedule; every text-generation feature in production started failing with a generic "API error" — nothing in our code had changed, and nothing told us why.
- Concept: external dependencies retire on their own schedule, not yours (PLAYBOOK L6) — never leave a `-preview`/`-beta` or soon-to-sunset model id in production, and keep a model inventory with retirement dates checked monthly. Note: the SECOND instance of this exact class — `gemini-3-pro-image-preview` (retiring ~2026-07-17) — was bumped to the stable `gemini-3-pro-image` on 2026-07-02 BEFORE it fired. The concept predicted the failure; that's the ladder working.
- In my words: "because third parties can choose to retire/discontinue whenever they like so we should be prepared"
- Where else: "claude API, (vercel and firebase changes too, especially vercel). all third party dependencies are candidates"
- Quiz question: You wire a new feature to a model id ending in `-preview` — what happens in a few months, and how do you find out?
- Internalized: no (streak 1 — teach-back + transfer correct 2026-07-04; needs a correct quiz answer on a separate day to flip to YES)

### 2026-07-06 — Share-card leaderboard drew on top of the new context line
- What happened: the redesigned share card added new bottom elements (a "what the points mean" line + a challenge banner). The leaderboard rows had a "never shrink below 64px" rule, so with 4+ players they quietly kept their size and drew straight over the new text — the first test render showed player names and the explainer line stacked on top of each other.
- Concept: on a fixed-size canvas, every element needs a space budget that the others respect. A "minimum size" rule turns "shrink to fit" into "silently overlap" the moment you add something below it — the fix is to make the layout self-fitting (shrink, then drop, then summarize "+N more"), never to hope the content stays small.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: You add a new line of text to the bottom of the share card and the card has a 7-player leaderboard — what are the three fallbacks that stop them colliding?
- Internalized: no

### 2026-07-06 — Regression drive clicked the wrong "Scramble" and had been red since the quick tiles shipped
- What happened: the deep regression drive opened games by "first button whose text contains the game name". When the Daily Scramble quick tile was added to Home (2026-07-03), "Scramble" started matching that tile first, so the drive landed on the Daily screen and failed — it had been silently red for three days, and the new Today's Pick tile would have added the same hazard for a different game each day.
- Concept: test selectors should target identity, not resemblance — match the exact title inside the specific element type (the game card's heading), because substring matching breaks the moment the UI grows a second element with an overlapping name. Verified pre-existing by stashing the day's changes and re-running before fixing.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: A regression test finds its button by checking the text "contains Scramble" — what kind of UI change breaks it, and what should it match instead?
- Internalized: no

### 2026-07-11 — Date-seeded Today's Pick tile broke the home smoke test — on a different game than it shipped with
- What happened: the CI smoke test asserted game titles with exact single-match queries (`getByText`). The Today's Pick tile duplicates ONE game's title on Home, and the seeded pick rotates daily — so the suite passed on the day the tile shipped (2026-07-06) and turned red five days later when the rotation landed on Taboo, with zero code change in between. (Same family as the 2026-07-06 drive-selector card, but the new twist is the *time* dimension, not the selector.)
- Concept: date-seeded UI makes tests time-dependent — "passes today" proves nothing about tomorrow. Any test that touches a screen with seeded/rotating content must be written to hold on EVERY date (tolerate duplicates with `getAllByText`, or pin the date in the test) — and the day a seeded feature ships is precisely the day its tests are least likely to catch the rotation.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: The home screen spotlights a different game every day and the smoke test passed all week — why can it still go red on Friday with no code change, and what makes the test date-proof?
- Internalized: no

### 2026-08-16 — Rebuilt a browser-drive script from scratch and got it wrong three times, while a working one sat in `scripts/`
- What happened: to verify the new Spin the Bottle landed where it pointed, I wrote a fresh headless-browser script. It failed three times in a row: it imported Playwright (this repo uses puppeteer), it clicked game titles as `button` elements (Home cards aren't buttons — the title is `.game-card h3`), and it waited on fixed `setTimeout`s for the splash instead of the screen actually rendering. Every one of those three problems was already solved, correctly, in `scripts/drive-games.mjs` — the repo's own regression driver, ~20 lines I could have copied.
- **Recurred 2026-09-23:** wrote the Would You Rather drive importing Playwright first, again; it failed on the missing package before `drive-games.mjs` was opened and copied. The card did not fire at the moment it was needed — worth quizzing.
- Concept: before writing a new tool, check whether the repo already contains one that solved the same problem — the existing one encodes fixes for environment quirks you haven't hit yet and will otherwise rediscover one failure at a time. This is the same "reuse the shared module" rule CLAUDE.md applies to game code (useCountdown, audio.ts, EndScreen), applied to the dev-tooling layer, which is exactly where it's easiest to forget because the script feels throwaway.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: You need a one-off script to poke at the running app. What should you look at before you write the first line, and why is "it's throwaway" the wrong reason to skip that?
- Internalized: no

### 2026-08-16 — The automated check said the arrow was correct while the screenshot showed it pointing past the name
- **Predicted again 2026-09-05:** every test passed on Ballpark's pack picker while the tiles were invisible in light mode. Third session running where the only defect that shipped past the tests was caught by looking at a screenshot.
- **And again 2026-09-23:** Would You Rather's drive passed, but the round-end screenshot read "went with the crowd on 7 of 10" on a run that included a 50/50 card — a dead-even split was being counted as siding with the majority. Only the screenshot showed it.
- What happened: I wrote a geometric assertion for the bottle spinner — read the rotation off the DOM, compute the angle, compare it with the highlighted seat's position. It reported `MATCH=true` on every spin. Then I looked at the screenshot: the sight-line ray ran from the bottle out to the rim, which put its arrowhead *past* the name chip rather than at it. Numerically dead-on; visually it read as pointing at whatever was behind the winner.
- Concept: an assertion proves the property you thought to encode, not that the interface communicates. Geometry, contrast, spacing and overlap can each be provably "right" and still read wrong to a human, because what the user reads is the relationship between elements, not any single measured value. On anything visual, a passing check licenses you to *look* — it doesn't replace looking. Note: this concept paid out on 2026-08-23 — The Tell's drive script passed every assertion with zero console errors, and the screenshot review is the only thing that caught a decorative element rendering as a grey disc. The card predicted the failure class; that's the ladder working.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: Your test confirms the pointer's angle matches the winner's angle to within a degree, and it passes every run. Name a way the screen can still show the wrong thing to a player at the table.
- Internalized: no

### 2026-08-23 — A decorative "glow" was really a clipped circle, and it only looked right on tall cards
- What happened: premium cards in this app get a soft colour wash in one corner. The pattern everyone copy-pastes is an oversized circle pushed off the card edge and hidden by `overflow-hidden` — on the big hero cards you only ever see its soft middle, so it reads as a glow. I reused it on the new game's shorter tiles, where the circle is nearly as tall as the card, so its hard edge landed *inside* the card. The result was a flat grey disc that looked like a rendering bug. Every automated check passed; the screenshot is what caught it.
- Concept: if a visual effect depends on being clipped to look right, it is only correct at the size you happened to test it at — the pattern silently encodes an assumption about its container. Prefer an effect that fades out on its own (here, a radial gradient to `transparent`, positioned with `inset-0`), so there is no edge to expose and no per-card offsets to retune. This is the visual equivalent of a magic number: the `-70px` offset was never a rule, just a value that worked once.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: A card decoration looks great everywhere you've used it, and you drop it onto a new, much shorter card. What's the specific thing that can now go wrong, and what kind of effect wouldn't have that problem?
- Internalized: no

### 2026-08-23 — Thirteen tests "failed" on text the app was rendering perfectly
- **Predicted again 2026-09-05:** the same trap cost 23 phantom failures on Echo's new test script. Recognising a written-down lesson after the fact is not the same as applying it, which is what the 2026-09-05 card is about.
- What happened: the new game's drive script asserted that the screen said "Round 3 of 12". It reported thirteen failures across the run. The app was correct — the copy is styled with Tailwind's `uppercase`, and the browser property the test read (`innerText`) returns text *after* CSS text-transform, so it was handing back "ROUND 3 OF 12". The test was comparing against source truth while reading rendered truth.
- Concept: a UI test reads what the browser *renders*, not what you *wrote* — and CSS can change the rendered text (case, injected `::before`/`::after` content, ellipsis truncation) without touching the markup. When an assertion fails on something you can plainly see is right on screen, suspect the reading, not the app: compare case-insensitively, or assert against a value the styling can't rewrite.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: Your test says the screen doesn't contain "Next round", but you're looking at a button that clearly reads "NEXT ROUND". What's going on, and what's the fix?
- Internalized: no

### 2026-08-23 — The app's own "are you sure you want to leave?" guard blocked its test from moving on
- What happened: mid-play screens deliberately set a browser `beforeunload` prompt so a player can't lose a game by closing the tab. The drive script tried to navigate back to the home page while a game was in progress; the guard fired, the headless browser sat on the native dialog, and the run died on a 30-second navigation timeout with an error that said nothing about exit guards.
- Concept: safety features that interrupt the *user* also interrupt *automation*, and they surface as timeouts rather than as "a dialog is blocking you". The durable fix is to reorder the test so it leaves from a screen with no guard (here: finish the game, then use the end screen's own exit), rather than to teach the test to punch through the guard — a test that routinely dismisses safety prompts stops being able to notice when one appears that shouldn't.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: Your automated run hangs and then times out on a navigation, with no useful error. The app has an "unsaved changes / are you sure?" prompt. What's likely happening, and why is "auto-dismiss every dialog" the wrong fix?
- Internalized: no

### 2026-08-24 — Called the work shipped when it had only reached a branch, so nobody could play it
- What happened: I built The Tell, ran every gate green, pushed to the working branch, and reported it as done — including "verified" and "shipped". It wasn't on the production app. Branch pushes only ever produce a Vercel *preview*; production deploys from `main`, which still sat at the previous release. The founder found out by opening the live app and not seeing the game, and had to come back and ask. The fix was thirty seconds of work (open PR, merge) — the cost was entirely in the false "done".
- Concept: "done" is defined by the place the user actually looks, not by the last step in your own workflow. A push, a green build and a passing test suite are all evidence *about* the work; none of them is delivery. The trap here is that each local checkpoint felt terminal — the branch instruction says push when complete, so "complete" quietly got redefined as "pushed". The check that would have caught it is the one I skipped: go to the URL a user would use and confirm the change is visible there. Worth noting the SOP already said this in plain words (`/ship`: "merge to `main` deploys production") — reading the right instruction is not the same as letting it define your finish line.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: Every test passes, the build is green and you've pushed. Name the one check still missing before you can honestly say a feature is live — and why "the CI is green" doesn't cover it.
- Internalized: no

### 2026-08-30 — The rule that made the game work was only enforced in one place, so a new feature quietly broke it
- What happened: Nerve is a game of chicken — you climb a ladder of dares and whoever refuses a rung first loses. The whole thing only works if the ladder always gets worse as you climb; a mild dare after a filthy one makes folding look ridiculous. The code that *built* each ladder got that right. Then I added a "swap this rung" button, and it grabbed any unused dare from the deck — so swapping near the bottom could drop a near-the-top dare underneath milder ones, and the ladder started going down. Nothing crashed. The build was green, the test suite was green. The round just silently stopped making sense.
- Concept: a rule that only holds where a thing is first *created* isn't really being enforced — every later piece of code that edits that thing is another place the rule has to hold, and that code usually gets written later, by someone thinking about a different feature. Two things saved it, both worth copying: (1) **store the thing the rule is about** — the ladder held loose dare objects, so at the moment of editing there was no way to even ask "is this one higher or lower?"; switching to store positions made the fix obvious; (2) **test the rule, not the feature** — "swapping changes the dare" passes happily on the broken version. "Every dare shown is higher than the one before it" is what caught it. And because the ladders are randomly drawn, one green run proved almost nothing — it took running the check six times for the broken case to show up.
- In my words: (parked at founder's request — 2026-08-30)
- Where else: (parked at founder's request — 2026-08-30)
- Quiz question: A rule is guaranteed by the function that creates something. Why is that not enough, and what kind of test catches the gap — versus the kind that misses it?
- Internalized: no

### 2026-09-05 — The house style guide was written before light mode existed, so following it correctly produced a broken screen
- What happened: Ballpark's pack-picker copied the tile recipe out of `CLAUDE.md` exactly as written — a very faint white fill with a very faint white border, which is what gives every other picker in the app that frosted-glass look on the dark navy background. It looks great. Then I switched the app to light mode and took a screenshot: the tiles were gone. Not broken, not misaligned — invisible. A 5%-white panel on a near-white page is nothing at all, so what was left was three chunks of floating text with a coloured bar beside each one. Every test passed. The tiles had rendered perfectly, in exactly the colour they were asked for.
- Concept: the style guide had been written when the app only had a dark theme, so "faint white" was a safe shorthand for "slightly lighter than the background". Once a light theme existed, that shorthand became a lie in half the app — but the guide still read like a rule, so copying it faithfully was the fastest way to spread the bug to every new screen. The app already had the right tool: named colours like "surface" and "border" that automatically mean the right thing in either theme. The rule of thumb is that any hardcoded white-or-black transparency in a background or border is a theme bug nobody has noticed yet. The process half matters just as much: no automated check can catch this, because nothing is wrong — the only thing that catches it is opening the screen in both themes and looking. That pass has now caught a real defect on two consecutive games.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: A written style rule in this repo produced a screen that was invisible in one theme, and every test still passed. What made the rule wrong, and what is the only check that could have caught it?
- Internalized: no

### 2026-09-05 — Twenty-three tests "failed" on text the app was rendering perfectly. Again.
- What happened: Echo's new test script reported 23 failures in its first run. Every one was the script's fault, and both causes were already written down. Half were the trap `notes/04` records: the browser hands back text *after* the styling has been applied, so a label styled to display in capitals comes back as "CHAIN HELD — +5 POINTS" while the script was looking for "+5 points". The other half were mine: I assumed the little chain tags rendered as "🍋 Lemon" with a space, so I stripped everything up to the first space — but there is no space in the markup, so I was stripping the whole thing and comparing empty strings to empty strings.
- Concept: a recorded lesson only pays off if it's applied *before* the first run, not recognised afterwards. The cheap defence is to build the guard into the tool rather than remember it at each use — the fix here was one shared helper that compares text case-insensitively, used everywhere from the start, so the trap can't be re-entered one assertion at a time. The second half is a different rule with the same shape: don't guess how the page is built, read one real value out of it and check your assumption before writing twenty checks on top of it.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: You already wrote down a testing trap weeks ago and then walked straight into it again. What changes that — remembering harder, or something you build into the tool?
- Internalized: no

### 2026-09-05 — The card dealer was perfectly fair and dealt the same hand every time
- What happened: Shortlist's app-side "case generator" picks a hidden suspect and writes the clues that narrow sixteen down to one. I checked it hard: nine thousand generated cases, every clue true, every case solvable, no case where you'd have to guess. All green, twice over. Then I noticed the test's own summary line said the five cases took 4, 4, 4, 4 and 4 clues. The rule I'd given it — cut the suspects in half each time — mathematically always takes exactly four steps to get from sixteen to one. So every case was the same length, every case paid the same points, and the one real decision in the game ("do we guess now or pay for another clue?") had quietly stopped being a decision at all.
- Concept: the checks I'd written all asked "is this case fair?" — and every case was. None asked "are the cases different from each other?" Those are two separate questions, and only the first one is obvious to test. Anything that generates content — puzzles, questions, hands, levels — needs both: rules about what it must never do, and rules about the spread of what it actually produces. The fix was to give each case a target length picked from a range rather than one fixed rule, and then to write the missing test in one line: across thousands of cases, at least three different lengths must appear, and the shortest and longest must actually reach the ends of the range. That line would have caught it on the very first run.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: A generator passes every correctness check you wrote and every case it produces is valid — yet the game it feeds is boring. What kind of test did you leave out, and why can no single-case check ever find it?
- Internalized: no

### 2026-09-05 — The game ended the round by itself, and the robot kept pressing buttons
- What happened: Target ends your turn the moment you hit the number exactly — there's no reason to make you confirm, nothing beats exact. The automated test plays a full solution into the app one tap at a time. Usually the target arrives on the last tap and all is well, but sometimes a middle step already lands on it (you need 300, and halfway through you make 300). The app correctly ended the turn and moved on; the test carried on tapping at a screen that no longer had any buttons, and died with "no operator +" — an error that points nowhere near the actual cause. It failed about one run in four, and the three green runs before it were exactly the kind of thing that gets shrugged off as flaky.
- Concept: an automated test that clicks through your app is a second person using it at the same time, and it wrongly assumes nothing happens unless it makes it happen. Any screen that can move on *by itself* — a timer running out, a win firing, an animation finishing — will eventually do so mid-sequence. The fix is two habits: check you're still on the screen you think you're on before each step of a multi-step interaction, and wait for the thing you actually need rather than guessing at a delay. The same test was also reading the answer mid-animation because it waited 600ms instead of waiting for the button to unlock — producing a "solution" that genuinely didn't add up, which looked like a bug in the maths and wasn't.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: Your automated test failed one run in four with an error that made no sense, and passed the other three. What kind of cause should you suspect first, and what makes waiting on a timer instead of a condition so dangerous in a test?
- Internalized: no

### 2026-09-06 — The test said it had covered the branch; nineteen runs in twenty it had
- What happened: The Line's browser drive plays deliberate wrong placements, and one of them is aimed *past the bottom of the line* because that is a different piece of screen from a miss aimed between two cards. The drive asserted it had done so. But it can only miss that way with a card that does not actually belong at the bottom — and the deal sometimes hands it nothing else, so about one run in twenty the branch was never reached and the check failed. My first fix (alternate every other miss) was worse: with two players every wrong turn fell on the same parity, so it aimed *every* miss the same way and covered nothing, while still passing whenever luck supplied the case. The fix was to stop waiting for the situation and create it — on a miss take the smallest card in hand, on a correct turn take the largest (which raises the line's ceiling and makes the next hand usable), then stop steering once the branch is claimed.
- Concept: a test that claims to have exercised a branch is only as trustworthy as its *guarantee* of reaching it. If reaching it depends on randomised content, the check is really testing the content generator, and its failures look exactly like real bugs — which trains you to hit re-run instead of read. Arrange the case you are making a claim about; randomise only the parts you are not.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: Your test asserts "we exercised the error path", it passes most runs and fails occasionally with no code change. What is probably wrong, and why is re-running the worst response?
- Internalized: no

### 2026-09-06 — A layout rule that had never worked, on every game screen, for months
- What happened: every game screen in PartySpark opens with `h-full flex flex-col` and pins a footer by letting the middle region grow with `flex-1`. None of it has ever worked: the app shell is `min-h-screen`, which is not a definite height, so `h-full` resolves to `auto`, the column is content-sized, and `flex-1` has nothing to fill. On a screenful of content "fills the viewport" and "ends where the content ends" look identical, so nobody noticed. The Line is where it stopped being invisible — its list grows every turn, so by the eighth card the player's own four cards had been pushed off the bottom of the screen and every turn started with a scroll past the whole line. Engine tests green, browser drive green across nine runs and four decks: the drive clicks by attribute, and an element that is off screen is still perfectly clickable.
- Concept: a CSS rule that depends on an ancestor can be dead for months while looking alive, because at one screenful of content the broken and working versions render the same. The thing that exposes it is always **content that grows** — a list, a chat, a leaderboard. And the defect shows up as an *interaction cost* (you have to scroll to reach your own controls), which is a category no assertion is written to notice. Related trap on the way out: once a region scrolls, centring it with `justify-content: center` clips the overflow at the top with no way to scroll back — collapsing spacers do the same job safely.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: A "pin the footer to the bottom" layout looks fine on twenty screens. What kind of screen finally proves it was never working, and why would clicking tests still pass?
- Internalized: no

### 2026-09-06 — The test looked for a button labelled "NEW" and the button was labelled "NEW6"
- What happened: the six newest games moved behind a NEW tab on the home screen, so every browser drive that opens one of them now has to click that tab first. I taught the drives to find it by its text — "starts with the word new". The tab's actual text is `NEW` followed by a little count badge reading `6`, and the browser hands both back glued together as "NEW6", so "starts with the word new" never matched: the word never ends. Nine scripts, all wrong the same way. A two-minute headless run came back with six games flatly "did not open", which reads like the feature is broken rather than the test. Then I lost a second full run to a different self-inflicted wound: I fixed the code but drove the *previous* build, because the drives play the compiled folder on disk, not the source.
- Concept: this is the July 6th "Scramble" card again from the other end. That one said stop matching on resemblance; this one says the replacement can't be a cleverer text pattern either, because visible text is decoration — copy changes, a badge appears, a designer wraps it in caps — and every one of those is a legitimate change that must not break the test suite. The durable fix is to put a stable hook in the app itself (here `aria-label="New games"`, which the screen reader wanted anyway) and have the tests aim at that: one thing to change if the label ever moves, instead of nine. The second lesson is smaller and purely mechanical: when the test drives a build artefact rather than source, "did I rebuild?" is part of the test, and a red run whose first suspect isn't the code should send you to check what you actually ran.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: A test finds a button by its visible text. Name two ordinary, correct UI changes that would break it while the app still works perfectly — and what should the test aim at instead?
- Internalized: no

### 2026-09-07 — Nothing stored and "turn it off" were the same value, so the clock I shipped ON shipped OFF
- What happened: three games got an optional timer, and "off" needed a value to save. I used zero. The problem is that a setting nobody has ever touched reads back as *nothing*, and the code that turns that into a number turns nothing into zero — the exact value I had just given a meaning to. So a player who had never opened the timer sheet looked, to the app, exactly like a player who had deliberately switched the clock off. Ballpark is the one game where the clock is meant to be on out of the box, and it would have shipped off for every new player. Every test I had written passed. What caught it was opening the screen and reading the chip: it said "No timer" on a fresh install.
- Concept: a setting has three states, not two — *never chosen*, *chosen: this*, and *chosen: nothing/off* — and the third one needs a value that cannot collide with the first. Reaching for zero (or an empty string, or false) puts "the user decided" and "the user never decided" in the same box, and the failure is invisible precisely because it only affects people with a clean slate, which is nobody on a machine you have already used. The general habit: check whether the setting EXISTS before you read what it says. And the reason a screenshot found it and the tests did not is that all my tests set the value first — they were all the second kind of user.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: You add an "off" option to a setting and save it as 0. What is the one kind of user who will see the wrong behaviour, and why will your tests all pass?
- Internalized: no

### 2026-09-07 — Third time on the same trap, because the fix I wrote down was a habit and not a tool
- What happened: the new Charades drive checked that each clue's little category label matched the deck file — "Situation", "Movie", "Saying". Six failures out of six. The app was right every time: that label is styled to display in capitals, and the browser hands text back *after* styling, so the script compared "Situation" against "SITUATION". This exact trap is already written down twice in this file (23 Aug and 5 Sep) and once in `notes/04`, and the recorded fix was "build the guard into the tool rather than remember it at each use — one shared helper that compares text case-insensitively, used everywhere from the start". I then wrote a brand-new drive script from scratch with its own private text-matching helper, because there is no shared one in `scripts/` — twelve drive scripts, twelve separate copies. The lesson had been recorded three times and implemented zero times.
- Concept: writing a lesson down is not the same as removing the trap, and the gap between them is invisible because the note *reads* like the problem is handled. A lesson whose fix is "remember to do X" will be re-learned on every new file, because a new file starts with nobody remembering anything. The only fixes that hold are the ones that change what the next person picks up by default — a shared helper they import instead of retyping, a template the new script is copied from, a stable hook in the app itself. The tell is in the wording: if a note's fix is a verb aimed at a human ("remember", "check", "be careful"), it hasn't been fixed yet. This session also proved the *other* half works — the drive scripts all now click by `aria-label` rather than visible text, which was the 6 Sep lesson, and it did hold, because that fix put something in the app instead of in someone's head.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: You've written the same lesson down three times and hit it a fourth. What does that tell you about the *shape* of the fix you wrote, and what kind of fix would have actually stopped it?
- Internalized: no

### 2026-09-07 — The Family deck ran out and quietly started dealing movies
- What happened: Charades has a Family Mix deck of everyday actions, household objects and animals. It held 61 items and the game deals a batch of 30, so by the second or third round the local pool was empty — at which point the code falls through to asking the AI for more. That request's prompt read "Generate a list of N popular and recognizable Movie Titles for a game of Charades. The category is: family_mix." The category name was pasted into a sentence that had already decided the answer was film titles. So the family deck, once exhausted, started serving Hollywood films to a table playing with children. No error, no warning, no failing test — the fallback did precisely what it was written to do. I only found it because I was counting pool sizes for an unrelated reason and happened to read the prompt next to them.
- Concept: a fallback is a *second implementation of the same requirement*, and it is the one nobody looks at, because it only runs in the state nobody tests — the state where the main path has run out. Two habits come out of this. First, size every content pool against how fast the game eats it: "61 items" means nothing, "61 items against a batch of 30" means the fallback is doing the real work by round three. Second, when you audit content, read the code that generates more of it — the generator is part of the dataset, and it can disagree with the file it's backing up without anything ever going red.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: A backup path in your app runs only when the main one is exhausted, and it serves the wrong kind of thing entirely. Why would no test catch that, and what's the cheap way to spot the risk before it bites?
- Internalized: no

### 2026-09-10 — Built four screens the founder then asked me to delete
- What happened: the brief was "the way we prefer to play is one clue and a 30s/60s timer to get that one clue, so the clues can be longer, harder — please review and revise the dataset." I heard the *play pattern* and built machinery for it: a brief screen where the card sits blurred until the actor taps Reveal, a per-turn verdict screen, a schedule of turns dealt up front, a 3/5/7 clues-each setting, and a difficulty curve so a match opened easy and ended hard. All of it worked, all of it was tested, and the very next instruction was "you've added more mechanics to the gameflow — keep it simple, keep the gameflow as it was. Card reveals clue, correct/incorrect leads to next card. It's efficient that way, with fewer steps." Removing it took 260 lines out of the file and left the feature better.
- Concept: the sentence described what the founder *wanted from the cards*, not a request for new screens — but "we play it this way" reads like a mechanic, so I built the mechanic. The tell I missed was that everything I added sat **between the card and the next card**, and the existing loop had nothing there on purpose. A game loop that has survived a dozen games is a decision someone already made; adding a step to it needs its own reason, not a side effect of a content brief. The cheap check before building: separate what was asked for (better clues) from what I inferred (a different way of playing them), and only the first one is the deliverable unless the second is asked for out loud. Everything I inferred was also the part that had to come back out.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: Someone describes how they like to use your product and asks you to improve the content. What are the two different things you could build from that sentence, and which one is the deliverable?
- Internalized: no

### 2026-09-10 — The prediction from three days ago came true on the very next script
- What happened: the new Charades drive froze for thirty seconds and died on "Navigation timeout". Cause: the play screen deliberately arms a browser "are you sure you want to leave?" guard so a real player can't lose a round by hitting refresh, and in a headless browser that hangs any page reload until something answers the prompt. The fix is one line — accept the dialog — and it is already sitting in five other drive scripts in the same folder, and the trap is already written up in this file from 23 August. I wrote a new script from scratch and re-acquired it, which is *exactly* what the card I wrote three days ago predicted would keep happening.
- Concept: last session's lesson said a fix shaped as "remember to do X" gets re-learned on every new file, because a new file starts with nobody remembering anything. This is that claim being confirmed inside one week, on a different trap, in the same folder — which makes it evidence rather than a theory. Twelve drive scripts each re-implement the same six helpers (launch, console filtering, click-by-text, dialog handling); every new one starts from a blank page and pays for the same lessons again. The concrete debt is now nameable: there is no `scripts/_drive-kit.mjs`. Until there is, the honest expectation is that drive number thirteen hits a trap that drives one through twelve already solved.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: You wrote down "this will keep happening until the fix lives in a shared tool" and then it happened again three days later. What is the actual outstanding task, and why does writing the lesson a fourth time not count as doing it?
- Internalized: no

### 2026-09-14 — Loosening a type to be honest about the data quietly switched off the check that was guarding three copies
- What happened: Roast Me's themes moved from a hardcoded `switch` to a data catalog, and the theme key's type went from a fixed list of six names to plain `string`. That was the right call — themes now rotate with the season, so a fixed list would be wrong the moment one retired. But somewhere else in the app a map of theme labels was declared as "a record keyed by a theme", and the moment "a theme" stopped meaning six specific names and started meaning any word, that map stopped being checked for completeness. It had six entries. There were now twelve themes. The compiler was satisfied, every test passed, the browser drive passed, and seven of the twelve themes shipped to production with a blank badge. I only found it by fetching the JavaScript the live site was actually serving and reading it.
- Concept: a type that lists its members is doing two jobs — describing the data AND forcing every place that enumerates it to stay complete. When you widen that type because the data really is open-ended, you keep the first job and silently lose the second, everywhere at once, with no error to tell you which places just became unguarded. The fix is not a better type; it's having fewer places. I had already caught this shape of problem once this session and written a test for it — but the test guarded the two copies I knew about and knew nothing about the third one living inside a component. Deleting the third copy is what actually fixed it: a list that exists once cannot disagree with itself.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: You change a setting's type from "one of these five names" to "any text", because the five names are about to become data. Nothing breaks and nothing turns red. What did you just switch off, and where do you go looking for the damage?
- Internalized: no

### 2026-09-14 — Drive script thirteen, and it paid for two lessons the first twelve had already bought
- What happened: I wrote a new browser-drive script for the Roast screens. It failed twice on things already solved elsewhere in the same folder. First, it walked into the adult PIN gate and reported "theme grid not found", because Roast Me is one of three games behind that gate and the script didn't know to type 0438. Second, it flagged blocked Google-Font requests as app errors, because it filtered console errors by reading the message text — and "Failed to load resource" messages carry their address somewhere else entirely, so the filter never matched. Both fixes already exist in sibling scripts. The card written on 10 September predicted this in as many words: "the honest expectation is that drive number thirteen hits a trap that drives one through twelve already solved." This is drive number thirteen. I hit two.
- Concept: this is now the third session confirming the same claim, which makes it a measurement rather than an opinion — a lesson recorded as a habit gets re-learned by every new file, because a new file begins with nobody remembering anything. The outstanding task has had a name since 10 September: there is no `scripts/_drive-kit.mjs` holding the shared launch, console-filtering, click-by-label, dialog-handling and PIN-clearing helpers that all thirteen scripts re-implement. I did not build it this session either — I fixed my own two traps locally and moved on, which is precisely the behaviour the card describes. Writing this card a fourth time still does not count as doing it, and the next drive will pay again.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: The same note has now predicted its own recurrence three sessions running and been right each time. What does that say about the difference between recording a lesson and removing a trap — and what is the one concrete thing that would end it?
- Internalized: no

### 2026-09-23 — The game told players its percentages were "global player votes". No votes were ever collected.
- What happened: Would You Rather showed a split under every card ("62% pick this") with the footnote "Percentages represent global player votes". Nothing in the app records a vote anywhere; the numbers were typed into the JSON by whoever wrote the cards. The line had shipped in code for months, and the founder's own question ("I don't know where that comes from") is what surfaced it.
- Concept: every number on screen has a source, and the label must name the real one. A figure presented as measured when it was estimated is a false claim to the user, even if the estimate is good — and no build, test or typecheck can catch it, because the code is working exactly as written. The fix was not to delete the numbers but to relabel them honestly ("PartySpark's estimates, not live votes"); real counts are a separate, later decision.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: A card shows "78% of players chose this". What do you check before you let that sentence ship?
- Internalized: no

### 2026-09-23 — Merged a PR seconds after opening it, before its CI had run
- What happened: asked to "push to main" (which is branch-protected, so it means PR + merge), I opened #117 and merged it immediately. GitHub allowed it because CI had not reported yet, so no required check was failing. The change had passed build + tests locally, and CI on `main` went green afterwards — but for about a minute production was deploying code CI had never looked at. On #118 the next day I waited for `build-and-test` to pass on the PR before merging.
- Concept: a check that has not run yet is not a check that passed. "Nothing is red" and "everything is green" look the same in a merge button that only blocks on failures. Local green is necessary but not sufficient — CI runs on a clean machine from the lockfile, which is exactly where "works on mine" breaks.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: The merge button is enabled and there are no red checks on the PR. Why is that not the same as "CI passed", and what do you look for instead?
- Internalized: no

### 2026-09-25 — The brief and the attached data described two different games, and I started filling the gap myself
- What happened: the Rank Me brief described 160 cards in three decks, each card carrying a hidden theme and an "ex" flag, scored out of 14. The attached file had 120 cards in six categories, no theme, no ex flag, and a different scoring system. I spotted the mismatch straight away and said so. But then, because the founder had asked me to carry on to merge, I started building anyway: I folded the six categories into three decks and wrote my own theme tags and my own "mentions an ex" flags. A few minutes later the founder sent the real file. It had 40 cards I had never seen and ten ex flags where I had guessed five, and every tag I'd written was thrown away.
- Concept: when a spec and its data disagree, one of them is stale, and the stale one is usually the older attachment. Filling the gap yourself doesn't close it. It produces data that *looks* authored but is really a guess, and nothing downstream (tests, build, screenshots) can tell the difference. The right move is to stop at the mismatch and ask which one is current, and not write content in the founder's name.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: You're handed a brief and a data file, and they don't match. Why is "just make the data fit the brief" risky even if the result looks perfect?
- Internalized: no

### 2026-09-25 — A list of tiles overflowed the phone screen because a grid column grew to fit its longest line
- What happened: Rank Me's deck picker used the same tile pattern as Would You Rather's. Each tile has a one-line description that is meant to cut off with "…". Rank Me's descriptions are longer, and instead of cutting off, the whole column grew wider than the phone. That pushed each tile's checkmark off the right edge of the screen. Every test passed; the screenshot is what caught it. Would You Rather has the same flaw. It only hides because its descriptions happen to be short.
- Concept: a CSS grid column set to `1fr` is not "one share of the space". It is "one share, but never narrower than its content", and a line that is told not to wrap has the width of the entire sentence. So the cut-off never happens: the column grows first. The fix is `minmax(0, 1fr)` (or `min-w-0` on the item), which lets the column be narrower than its content so the "…" can do its job. Like the corner-glow card of August, a copied pattern held only because the content it was first used with happened to fit.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: A row of text is set to cut off with "…" when it's too long, but on the phone the whole card grows off the screen instead. What is the layout doing, and what one-word idea fixes it?
- Internalized: no

### 2026-09-25 — Drive script fourteen paid for the same two lessons again
- What happened: the new Rank Me drive froze for 30 seconds and died on "Navigation timeout". That was the game's own "are you sure you want to leave?" guard, which the ledger has described since 23 August. Once past that, it flagged blocked Google Fonts and a manifest icon as app errors: the same console-filter trap drive thirteen hit on 14 September. Both fixes already exist in sibling scripts, and I re-found both from scratch. One thing went better: rather than silently dismissing every dialog, the drive now asserts that the leave prompt appears exactly once, at the one moment it should. The guard is being tested rather than punched through, which is what the August card asked for.
- Concept: this is the fourth session in a row that confirms the 10 September card, so it is no longer a lesson to relearn. It is a missing tool, `scripts/_drive-kit.mjs`, and I have flagged it to the founder as its own task instead of writing this card a fifth time.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: The same trap has now been written up four times and hit five. What single piece of work would make the fifth card unnecessary?
- Internalized: no

### 2026-10-02 — Vercel retired Node 20 and every deploy failed, behind a green check
- What happened: the multiplayer work was finished and CI was green, but the first preview deploy had failed before installing anything: "Node.js Version 20.x is discontinued and must be upgraded." The project pinned Node 20 in `package.json`; the last production deploy a week earlier had worked, so nothing in our code changed, Vercel's rules did. Merging would have failed to deploy production too, even a plain redeploy of `main`. On the PR, the only Vercel check (*Vercel Preview Comments*) showed a green tick the whole time, because it reports that the bot posted its comment, not that the build worked. Caught only by opening the deployment's own state. Fixed by moving to Node 24 (the version Vercel asked for), verified locally on 24 and then on the preview (Redis self-test passing) before merging.
- Concept: this is the 2026-06-01 Gemini card again, one layer down. A platform retires a runtime on its own schedule exactly as a provider retires a model ("vercel… especially vercel" was the founder's own answer on that card). The second lesson is about the signal: a green tick only means what that specific check measures. "Deployed" is proved by the deployment's status, never by a check with a similar name.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: The PR shows a green Vercel tick and CI passed. Name the one place you look to know the app actually deployed, and one reason a platform could break your deploy without you changing a line.
- Internalized: no

### 2026-12-19 — Wrote "the biggest wave ever surfed" as a card in a deck whose rule is "numbers that never change"
- What happened: drafting new cards for The Line, I labelled several as records — "The biggest wave ever surfed", "The water speed record", "The marathon world record". The Line's own rule (in CLAUDE.md) is that every value must be non-drifting, and a record drifts by definition. The surfing one was close to going wrong: a bigger 2024 wave is waiting to be made official, and once it is, the card's printed answer would be wrong without anyone touching the app. I caught it on a re-read before shipping and relabelled each card to the specific event ("Sebastian Steudtner's record wave at Nazaré, 2020", "Ken Warby's 1978 water speed record"). No test could have caught it: every number was correct on the day it was written.
- Concept: a fact that can change needs a label that pins it. "The tallest / fastest / biggest X" is a question whose answer moves. "X, in 2020" is a fact that never does. It's the same family as the 23 September "global player votes" card: the label must say exactly what the number is, because the code will happily show a true number under a false description.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: A card reads "The fastest train in the world — 603 km/h". Why could it be wrong next year without anyone editing the app, and how would you reword it so it never can be?
- Internalized: no

### 2026-12-19 — The test said the app's number was wrong. The test's own copy of the rule was out of date.
- What happened: for the How Many deck I taught The Line's number formatter to add commas to plain counts ("86,400" instead of "86400"). The engine tests passed. Then the browser drive failed: "Minutes in a week showed 10,080". The app was right. The drive keeps its own copy of the formatting rule on purpose, so it can check the app independently instead of trusting it, and that copy didn't know about commas. I updated the copy, re-ran clean, and wrote in CLAUDE.md that the two must change together.
- Concept: an independent checker is a deliberate second copy of a rule. That's where its power comes from: it can disagree with the app. But it also means every rule change has two places to land. When checker and app disagree, the first question is which one is stale, not "fix the app". Here it was the checker; next time it may be the app, and that's the case the copy exists for.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: The app shows "10,080" and the test script insists it should be "10080". Before you change the app, what do you check, and why might the test be the one that's wrong?
- Internalized: no

### 2026-12-19 — Three months of finished 5 Alive work sat on a branch nobody remembered
- What happened: asked to grow 5 Alive's Easy deck, I listed the remote branches only to check for clashes with a parallel session, and found `claude/5-alive-database-expansion-tfr138`: a September session had already grown 5 Alive from 751 to 1,673 categories, built two new decks, cleaned 41 duplicates out of Hard, written a CI test, and wrapped with two LEARNINGS cards. None of it was ever merged, so none of it existed as far as the app, CLAUDE.md or LEARNINGS knew. The founder didn't remember it either. Without that clash check I would have written a second 5 Alive expansion on top of a forgotten first one, and if the old branch had ever been merged after mine, the two would have conflicted line by line. It ended up shipped as a "Testing" section so the founder could judge it on the live app.
- Concept: an unmerged branch is invisible inventory. Work isn't "done" when it's written, or even when a session wraps; it's done when it's merged or deliberately thrown away. Anything in between quietly goes stale, and nobody's records (the code, the notes, the founder's memory) include it. That's why a session should end with its branch merged or explicitly marked as parked, and why "what's already on a branch?" belongs at the start of any content task.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: A session finishes a feature, wraps, and the branch is never merged. Three months later, who knows that work exists, and what's the cheap check that would have found it before starting over?
- Internalized: no

### 2026-12-19 — Wrote 11 categories that broke a rule the founder had already stated
- What happened: the founder's first message said to keep 5 Alive "generic" and lean only lightly toward his nephew's interests. My first batch of 177 Easy categories still included short closed lists: Santa's reindeer (nine answers, most people know three), Avengers, Roald Dahl books, Toy Story / Shrek / Simpsons characters, Football positions. In the next message he restated the rule more sharply ("broad-based… generic rather than too specific"), and I cut 11 and moved 18 to the new Holidays deck. It cost a second pass, not a bug, but the rule was in his first message and I applied it loosely.
- Concept: for content, the design rule is the spec. "Easy to answer" was the wrong test; this game's test is "far more than five answers, so it never feels like a quiz with a right list". When the founder states a taste rule, turn it into a concrete test you can apply to every item before writing, not something to judge by feel afterwards. It's now written into CLAUDE.md's 5 Alive row so the next session starts with it.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: For 5 Alive, is "Santa's reindeer" a good Easy category? Say why or why not using the game's design rule, in one sentence.
- Internalized: no

### 2026-12-19 — A find-and-replace that matched nothing reported success
- What happened: while building Riddle Me This, an earlier script had re-saved `riddles.json` with different line breaks. A later one-line find-and-replace (`sed`) aimed at the old layout matched nothing, changed nothing, and still exited "OK". The very next test run failed on exactly the thing the edit was supposed to fix, which is the only reason it was caught within seconds rather than shipping. (Positive note: the 2026-08-16 "copy the existing drive" card fired this time. The new drive was built from `drive-would-you-rather.mjs` with puppeteer and worked first run.)
- Concept: "the command didn't complain" is not "the change happened". A text substitution that finds no match is a silent no-op by design, so any automated edit needs a check that the target was actually there (count the matches, or re-run the test that motivated the edit). The edit scripts that assert `count == 1` before replacing never had this problem.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: You run a find-and-replace across a file and it finishes with no error. What can you still not conclude, and what one-step check tells you?
- Internalized: no

### 2026-12-25 — A test script hung because it opened two games in two tabs at once
- What happened: to save time, the new Christmas test script opened Fact or Fiction and 5 Alive in two tabs of one browser. One passed and the other sat still until it timed out. The app was fine: browsers pause animation in a tab that isn't in front, and both the round timer and the script's own waiting run on that. Running them one after the other fixed it.
- Concept: a background tab is not a running tab. Anything driven by animation frames stops when the tab is hidden, so tests that run side by side need separate browsers, not separate tabs.
- In my words: (pending — answer at next wrap)
- Where else: (pending — answer at next wrap)
- Quiz question: Two games are open in two tabs and one test freezes. Why might the game itself be fine?
- Internalized: no
