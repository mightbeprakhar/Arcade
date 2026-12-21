# The Game Lab (solve any game)

**One line:** type in any two-player game, as a payoff matrix or as a game tree, and the Lab solves it in full, with exact fractions and the working shown.

Open it from the arcade floor (the green **GAME LAB** tech bench, or the **GAME LAB** button beside PRESS START), or go to `/lab`. Each arcade game's Solve stage also has an **OPEN IN GAME LAB** link that loads that game's payoffs.

The Lab is a tool, not a game: it has no score and no Humans vs Nash entry.

## What it can solve

- **Normal-form games** (simultaneous moves): two players, each with 2 to 6 strategies.
- **Extensive-form games** (sequential moves) with perfect information: decision nodes for player 1 or 2, chance nodes (Nature) and terminal payoffs, up to 60 nodes.
- Not yet: hidden moves (information sets), more than two players, cooperative or repeated games.

## Using the normal-form tab

1. Pick a **preset** (Prisoner's Dilemma, Chicken, Truck vs car, Stag Hunt, Battle of the Sexes, Matching Pennies, Rock–Paper–Scissors, Hawk–Dove, a 3 × 3 example) or start from a blank game.
2. Choose the number of strategies for each player and type their names.
3. Type the payoffs. Each cell has two boxes: the row player's payoff (blue) and the column player's (red). Whole numbers, decimals (`0.25`) and fractions (`1/4`) all work. A box that is not a number is outlined in red.
4. Press **SOLVE**. The solution comes in six panels, each of which can be folded away:
   1. **Summary:** the game's type (if it is a well-known one), how many equilibria there are, and a one-line verdict.
   2. **Best responses:** best responses are underlined; pure Nash equilibria are framed in gold.
   3. **Dominance and IESDS:** step through the elimination rounds; removed strategies grey out.
   4. **All equilibria:** every equilibrium, pure and mixed, as fractions with expected payoffs. Click one to see its indifference equations built line by line.
   5. **Pareto and security levels:** efficient outcomes (dashed teal), each player's maximin value, and the value of the game if it is zero-sum.
   6. **Picture:** for a 2 × 2 game, the best-response diagram; for 2 × n or m × 2, the payoff lines and their envelope.

## Using the extensive-form tab

1. Pick a preset (Startup Entry, Entry with a credible threat, a small Ultimatum game, a 4-stage Centipede) or a blank tree.
2. Edit the tree on the left. The drawing on the right updates as you type.
   - Each node can be a move by player 1, a move by player 2, a chance node or an end (payoffs).
   - Add, rename or delete actions. Deleting an action removes everything below it.
   - A chance node's probabilities can be fractions or decimals and must add up to exactly 1.
3. Press **SOLVE BY BACKWARD INDUCTION**. The tree solves itself from the leaves up, one node per step: each node gets its value, unchosen actions are crossed out, and the equilibrium path lights up at the end. Use BACK, NEXT NODE, PLAY/PAUSE or SHOW ALL to control it.
4. The **subgame-perfect equilibria** panel lists every player's full plan. If a player is indifferent somewhere, every tie-break is listed as a separate SPNE.
5. The **normal form** panel converts the tree to a matrix of full plans. It points out the Nash equilibria that are **not** subgame perfect: those rest on threats that would not be carried out. If the matrix fits (6 × 6 or smaller), **OPEN IN THE NORMAL-FORM TAB** solves it there too.

## Sharing and export

- **COPY SHARE LINK:** puts the whole game into the link itself (compact JSON, base64url-encoded, in `/lab?g=...`). Anyone who opens the link sees the same game, already solved. Nothing is stored on a server, so the link keeps working offline. A broken or cut-off link opens the Lab with its usual example and says so.
- **COPY AS LATEX:** the payoff matrix as a `tabular` (pure equilibria starred) and the list of equilibria with `\tfrac` fractions, ready for a report. It needs `\usepackage{amsmath}`. For a tree, it copies the strategic form with the subgame-perfect cells starred.
- If the browser will not copy (for example, because permission was refused), the text appears in a box so you can copy it yourself.

## How it works, in plain words

**Exact numbers.** Every number is stored as a fraction of two whole numbers (using JavaScript's `bigint`), so 1/3 stays 1/3 and nothing is rounded. A decimal you type is read exactly: `0.1` is 1/10. The screen shows the fraction with its decimal beside it, e.g. 1/3 (0.333).

**Best responses and pure equilibria.** For each column, find the rows with the highest row payoff (ties count), and the same for columns. A cell that is a best response for both players is a pure Nash equilibrium.

**Dominance and IESDS.** A strategy is strictly dominated if another strategy pays strictly more against everything the opponent might do. When the opponent has two strategies, the Lab also checks for domination by a mix of two other strategies (for example 1/2 of one and 1/2 of the other). IESDS removes every strictly dominated strategy of both players, then checks again in the smaller game, round after round, until nothing more can be removed. The order of removal does not change the result.

**All equilibria: support enumeration.** In a mixed equilibrium, each player mixes only over strategies that give them the same, best, payoff. The Lab tries every pair of equal-sized sets of strategies ("supports"); there are 923 pairs in a 6 × 6 game. For each pair it:
1. writes the indifference equations: the opponent's mix must make every strategy in the support pay the same;
2. solves them exactly by Gaussian elimination;
3. keeps the answer only if every probability is non-negative and no strategy outside the support pays more.

Each answer is then re-checked independently: no player can gain by switching to any pure strategy. A 6 × 6 game solves in well under a second.

**Degenerate games.** When a strategy has more than one best response (a tie), a game can have a whole range of equilibria rather than a few separate points. The Lab says so, and lists the separate ones it found; every one of them still passes the check.

**Pareto efficiency.** An outcome is efficient if no other outcome is at least as good for both players and strictly better for one.

**Security levels.** A player's maximin value is the most they can guarantee whatever the opponent does. For a zero-sum (or constant-sum) game, it is the value of the game, and in that case the equilibrium strategies are exactly the maximin strategies.

**Classification.** The Lab compares the order of each player's payoffs with the shapes of well-known games (under any relabelling of strategies): Prisoner's Dilemma, Chicken / Hawk–Dove, Stag Hunt, Battle of the Sexes, Matching Pennies, coordination games, zero-sum and constant-sum games.

**Backward induction.** Start at the nodes just above the leaves. A player at a decision node picks the action that pays them most (all tied actions are kept); a chance node is worth the probability-weighted average of its branches. Replace the node by its value and move up, until the root is reached. Doing every tie-break gives every subgame-perfect equilibrium.

**From a tree to a matrix.** A strategy in a tree is a full plan: one action at every node where that player moves, even nodes that are never reached. The Lab lists every plan for both players (up to 64 each), plays each pair through the tree (averaging over chance), and builds the matrix. Its Nash equilibria include the subgame-perfect ones, but also equilibria that rely on empty threats.

## The arcade's games in the Lab

| Game | What the link opens |
|---|---|
| Ultimatum | The full tree: 11 offers (₹0 to ₹10,000 in ₹1,000 steps), each followed by Accept or Reject. Two SPNEs: offer ₹0 (accepted) and offer ₹1,000. |
| Chicken | The Chicken matrix, or Truck vs car if the asymmetric toggle is on. |
| Advertising | One round as a matrix: the Prisoner's Dilemma. |
| Waiting Game | One minute of the standoff as a 2 × 2 game: concede or wait. The mixed equilibrium concedes with probability c/(V + c) = 1/11 per minute, close to the game's λ = c/V = 0.1, and both expect 0: the prize is burnt in full. |
| Startup Entry | The entry tree with the probability from the slider and the credible-threat setting. |

## Where the code is

- `src/engine/lab/`: all the maths, with no React. `fraction.ts`, `linalg.ts`, `normalForm.ts`, `extensiveForm.ts`, plus presets, share links (`share.ts`), LaTeX export (`latex.ts`) and the arcade links (`fromArcade.ts`). Every file has Vitest tests.
- `src/pages/lab/`: the page, the editors and the solution panels.
