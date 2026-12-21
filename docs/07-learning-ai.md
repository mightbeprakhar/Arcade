# Learning AI opponents

**One line:** every game can swap its textbook opponent for a **Learner**. The textbook opponent plays the equilibrium and never adapts. The Learner watches the class, updates a belief after every round, and best-responds to what it has learned.

The textbook opponent is still the default, and nothing about it has changed. The Learner shows a second lesson: **an equilibrium assumes both sides already know how the other plays.** A Learner has to find that out, so a class that leaves the equilibrium can teach it something, for good or bad.

## How to use it

1. Open a game's **Play** stage. Above the play area there is an **OPPONENT** toggle: **TEXTBOOK** (the default) or **LEARNER**.
   - Textbook: "plays the equilibrium and never adapts."
   - Learner: "watches you and adapts every round."
   - The toggle can only be changed before round 1 of a series. After that it is locked until a new series starts.
2. In Learner mode an **INSIDE ITS HEAD** panel appears beside or below the game, with a small pixel brain:
   - **Belief bars:** what the Learner currently thinks of the class, as percentages.
   - **ITS LAST MOVE:** one plain sentence on why it made its last move. It appears only **after** the round, so the class can never read the move in advance.
   - **Show its next move (presenter only):** visible only in Presenter Mode (press `P`) and off by default. It reveals the Learner's move before the vote. Use it for teaching, never during real play.
   - **HOW IT LEARNED:** after a series, a line chart of its key belief round by round.
   - **WIPE ITS MEMORY:** after a confirmation, resets the belief to its starting point.
3. The **Debrief** stage adds a card, **WHAT THE LEARNER DID**, if the class played the Learner in that game this session. It shows the model in one line of maths, the lesson in two or three sentences, and where its belief ended up.
4. **Humans vs Nash** tags each Learner result **vs the Learner**.
5. **NEW SESSION** on the arcade floor also clears every Learner's memory.

Two modes stay Textbook only, and their toggles say so: the Ultimatum **Proposer** round (Round A: the responders are strangers by design) and the Startup **Founder** role (as founder, the class faces the textbook incumbent).

## The five Learners

Every number below lives in an exported `LEARN` object in that game's file under `src/engine/learn/`.

### 1. Chicken: the other driver (weighted fictitious play)

- **Belief:** the chance the class goes straight,
  `b = (w0·b0 + Σ γ^(n−i)·x_i) / (w0 + Σ γ^(n−i))`, where `x_i = 1` if the class went straight in round i.
  It starts at the class's own MSNE probability `b0` (1/10 on the symmetric bridge), worth `w0 = 10` rounds. Each older round keeps `γ = 0.85` of its weight, so recent rounds count most.
- **Choice:** `P(it goes straight) = 1 / (1 + e^(−β·(U_D − U_S)))` with `β = 3`. `U_D` and `U_S` are its expected payoffs for going straight and for swerving, read from the bimatrix, so Truck mode needs no special case.
- A committed round (the Commit power-up) counts as the class going straight.
- The belief **carries over** from one series to the next, until Wipe its memory.
- **Lesson:** going straight early teaches it you are reckless, so it swerves. This is commitment through reputation.
- **Simulate stage, Two learners card:** two plain fictitious players (counts, no discount, ties go to Swerve) play 500 rounds. Their long-run frequencies approach the mixed equilibrium, but their actual play cycles in long runs and looks nothing like it.

### 2. Advertising: Bean There (Bayes over strategies, then planning)

- **Belief:** a probability for each of the 7 library strategies (Always Ad, Always Save, Tit-for-Tat, Grim Trigger, Pavlov, Generous TFT, Random), equal at first. After each week it applies Bayes' rule:
  `P(k | moves) ∝ P(k) · Π [(1 − ε)·P_k(move) + ε/2]`, with a tremble `ε = 0.1`, so one surprise never rules a strategy out completely.
- **Choice:** it looks `h = min(weeks left, 10)` weeks ahead and scores all `2^h` plans of its own moves (1,024 at most) against each strategy, weighted by the belief. It plays the first move of the best plan (ties go to Save), then plans again the next week.
- The belief starts fresh at each 20-week match.
- **What happens:** against a reciprocal class (Tit-for-Tat, Grim Trigger, Pavlov, Generous TFT, Always Save) it saves for weeks 1–19, then advertises in week 20, when no future is left to protect. Against Always Ad it switches to Ad from week 2.
- **Lesson:** it never tests whether you are a pushover, because one test against a Grim Trigger costs 18 weeks of peace.
- **Simulate stage, Learner vs the library card:** a 20-week season against each library strategy, with what it ended up believing.

### 3. Ultimatum (Round B): the regular proposer (Thompson sampling)

- **Belief:** a probability for each possible minimum acceptable offer m = ₹0, ₹1,000, …, ₹10,000. It starts from a rough experimental shape, in which offers below about 20% of the pie are often rejected.
- **Learning:** an acceptance at x only says `m ≤ x`, and a rejection only says `m > x`. It never sees the minimum itself. A tremble `ε = 0.05` keeps one odd answer from ruling anything out.
- **Choice:** it draws one m from its belief and offers exactly that, so it mostly offers what it thinks will just pass and sometimes probes higher or lower.
- The belief starts fresh each 5-round series.
- **Lesson:** a tough Responder trains a repeated proposer to offer more. Over many random runs, a class holding out for ₹6,000 banks about ₹14,400 in 5 rounds, against about ₹8,700 for a class that accepts ₹1,000. In the one-shot game, that toughness is an empty threat.

### 4. The Waiting Game: the roommate (Beta–Bernoulli)

- **Belief:** Beta(a, b) on h, the class's chance of giving in during any one minute. Its starting mean is the textbook rate `h*(0)` (about 9.5% when V = ₹200 and c = ₹20), worth 10 minutes of evidence.
- **Learning:** a minute the class waits adds 1 to b, and a minute it gives in adds 1 to a.
- **Choice each minute:** it compares its estimate `ĥ = a/(a+b)` with the textbook rate `h*(t)`.
  - `ĥ > 1.15·h*(t)`: the class looks soft, so it **waits**.
  - `ĥ < 0.85·h*(t)`: the class looks tough, so it **gives in now**.
  - Otherwise it gives in with probability `h*(t)`, exactly like the textbook roommate.
- The belief **carries over** from one standoff to the next, until Wipe its memory.
- **Lesson:** at its starting belief it plays the textbook. Give in fast once and it waits you out: leaving the equilibrium is exploitable.
- **Censoring:** once it gives in, it never sees how much longer the class would have held out. A class that would have waited for ever looks the same as one about to crack.

### 5. Startup (class = incumbent): the founder (Beta–Bernoulli)

- **Belief:** Beta(0.5, 1.5) on f, the chance the incumbent starts a price war (starting mean 25%).
- **Choice:** it enters only if entering beats staying out on average:
  `p·(6 − 8f̂) + (1 − p)·(1 − 4f̂) > 0`, built from the engine's payoffs. A tie means it stays out.
- **Learning:** only when it enters (a fight adds 1 to a, accommodation adds 1 to b). If it stays out it learns nothing.
- With p = 0.6: it enters at first (f̂ = 0.25, value 2.4). After one fight it still enters (f̂ = 0.5, value 0.8). After two fights it stays out (f̂ = 0.625, value 0) and never enters again.
- The belief starts fresh each 5-market series.
- **Lesson:** this is the chain-store paradox (Selten 1978). Backward induction says the incumbent should never fight, yet fighting early pays because the founder learns from it: reputation, as in Kreps and Wilson (1982). Once it stays out it never finds out you were bluffing, a **self-confirming equilibrium**.

## Scoring against the Learner

- Results are recorded exactly as before. Points use the same ranges.
- The **Nash** number is what the textbook strategy would have earned **against a fresh Learner facing the same chance draws**, because a Learner reacts to what it is shown:

| Game | Nash benchmark in Learner mode |
|---|---|
| Chicken | Unchanged: the MSNE value does not depend on the opponent |
| Advertising | Always Ad (the finite-horizon SPNE) against a fresh Learner |
| Ultimatum | Accept anything above ₹0, against a fresh proposer with the same random seed |
| Waiting Game | Unchanged: the MSNE value does not depend on the opponent |
| Startup | Best-respond (accommodate; fight in Low only with the reputation toggle), against a fresh founder on the same markets |

The Ultimatum and Startup score panels show the same benchmark, labelled **NASH VS SAME PROPOSER** and **NASH VS SAME FOUNDER**.

## Optional: remembering past classes

This is **off by default**, so a demo or viva always meets the same, predictable Learner.

- In Presenter Mode the Inside its head panel has a **Remember past classes (presenter only)** checkbox. It is one switch for all five games, and it stays set on this computer.
- While it is on, each game keeps its latest belief in `localStorage` (`gt-arcade-learner-memory-v1`). When the next class starts (a new tab, or **NEW SESSION** on the arcade floor), that belief becomes the game's memory. A refresh is the same class and is not counted again.
- Every series then starts from the prior **blended with the memory at half the prior's strength**:
  - Beta beliefs (Waiting Game, Startup): the remembered mean is added as `0.5 × (a + b)` extra observations;
  - probability lists (Advertising, Ultimatum): `(prior + 0.5 × past) / 1.5`;
  - Chicken: the remembered belief counts as `0.5 × w0 = 5` rounds of play, which fade like any old round.
- Example: a founder whose last class fought it twice ended at `f̂ = 0.625`. The next class's founder starts at `f̂ = 0.375`, not 0.25, but entering is still worth 1.6, so it still enters.
- The panel says **Has played N past classes**. **FORGET ALL CLASSES** clears the memory. Turning the switch off stops using the memory without deleting it.
- The Nash benchmark in Learner mode starts from the same remembered belief, so the comparison stays fair.

## How it works inside

- **One shape for every Learner.** Each learner is a set of pure functions over a plain-JSON belief (`Learner<Belief, Ctx, Action, Obs>` in `src/engine/learn/common.ts`):
  - `prior`: the starting belief;
  - `act`: its move plus a one-sentence `why`;
  - `update`: the belief after one observation;
  - `describe`: the headline and bars for the panel.

  This means a belief can be saved, replayed and tested without React.
- **No hidden randomness.** Learners never call `Math.random`. Each series has two seeded streams (`mulberry32`):
  - `world`: chance moves such as Startup demand;
  - `mind`: the Learner's own coin flips.

  Both seeds are kept with the series, which is how the Nash benchmark replays exactly the same markets.
- **Memory.** Memory across classes lives in `src/state/memory.ts`. Beliefs, opponent choices, seeds and the How it learned trail live in `src/state/learners.ts`, in `sessionStorage` under `gt-arcade-learners-v1`. A refresh keeps them, and a new tab is a new class. Every read and write is wrapped in try/catch, so the app works without storage.
- **Tests.** Every number in this document is a Vitest test in `src/engine/learn/*.test.ts`. A regression snapshot (`src/state/textbook.snapshot.test.ts`) plays a seeded Textbook series in every game and checks the moves, payoffs and recorded results. It was recorded from the code as it was before the Learners existed, and it still matches.
