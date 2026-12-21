# Game Theory Arcade

A pixel-art arcade of five classic games from game theory. The class plays each game by show of hands, then the app solves it on screen with the maths, runs simulations, and compares what the class did with the Nash prediction.

**Play it live:** https://arcade-gt.vercel.app

Every game runs the same loop: **Story → Play → Solve → Simulate → Debrief**. The last screen, **Humans vs Nash**, compares the results with the equilibrium in every game.

## The five games

| # | Game | What it teaches |
|---|---|---|
| 1 | **Ultimatum Game** | Backward induction and subgame-perfect equilibrium; why the "rational" offer is almost nothing; fairness as a payoff (Fehr–Schmidt inequity aversion); the strategy method |
| 2 | **Game of Chicken** | Two pure equilibria and a coordination problem; mixed strategies by indifference; why your mix depends on your opponent's payoffs; risk dominance |
| 3 | **Advertising Game** | Dominant strategies and the Prisoner's Dilemma; finite vs infinite horizons (δ ≥ 0.5); reciprocity, tournaments, and how noise breaks strict reciprocity |
| 4 | **The Waiting Game** | War of attrition; equilibrium as a constant quitting (hazard) rate λ = c/V; full rent dissipation; escalating and asymmetric costs |
| 5 | **Startup Entry** | Sequential games with a chance move; credible vs non-credible threats; expected utility and risk attitude |


## Game Lab: solve any game

The arcade also has a **Game Lab** at [`/lab`](https://arcade-gt.vercel.app/lab) (the green tech bench on the arcade floor). Type in any two-player game and it shows the full solution, with exact fractions:

- **Payoff matrices** up to 6 × 6: best responses, dominance and IESDS round by round, **every** Nash equilibrium (pure and mixed) with its indifference equations, Pareto efficiency, security levels, and the best-response picture.
- **Game trees** with chance moves: animated backward induction, every subgame-perfect equilibrium, and the tree's normal form showing which Nash equilibria rest on empty threats.
- **Share links** that carry the whole game in the URL, and **Copy as LaTeX** for reports.
- Each game's Solve stage has an **Open in Game Lab** link that loads its payoffs.

How to use it and how the algorithms work: [docs/06-game-lab.md](docs/06-game-lab.md).

## Learning AI opponents

Every game's Play stage has an **OPPONENT** toggle: **TEXTBOOK** (the default, which plays the equilibrium and never adapts) or **LEARNER**, which watches the class and adapts every round.

- **Chicken:** the other driver learns how often you go straight (weighted fictitious play).
- **Advertising:** Bean There works out which strategy you are playing, by Bayes' rule, and plans ahead.
- **Ultimatum:** a regular proposer learns your minimum acceptable offer.
- **Waiting Game:** your roommate learns how fast you give in.
- **Startup:** a founder learns whether you really fight a price war.

An **INSIDE ITS HEAD** panel shows what it believes, why it made its last move, and how its belief changed. The Debrief adds a **What the Learner did** card, and Humans vs Nash tags those results **vs the Learner**. Textbook mode plays exactly as before; a regression snapshot test checks this.

An optional presenter switch, **Remember past classes** (off by default), lets the Learners start each new class from what earlier classes taught them.

How each Learner works and what it teaches: [docs/07-learning-ai.md](docs/07-learning-ai.md).

## How it's built

- **Vite + React + TypeScript**, Tailwind CSS, Framer Motion, Recharts, KaTeX, React Router.
- All game maths lives in `src/engine/` as plain TypeScript, with Vitest tests for every equilibrium value. The Learners (`src/engine/learn/`) are pure functions driven by seeded random streams, so every series can be replayed. The Game Lab's solver (`src/engine/lab/`) uses exact fractions and is checked against the arcade's own engines and a 500-game fuzz test. The UI reads every number from the engine; nothing is hard-coded on screen.
- Works offline once loaded: fonts are bundled and there are no runtime API calls.
- Deployed on Vercel; `vercel.json` rewrites all routes to `index.html` so deep links work.

