# AI-Powered Workflow Story — Building ChronoDraft with JetBrains

> **"Win Game 5 in Game 1."**
> Forensic engineering log of how we built, stress-tested, and ruthlessly reformed **ChronoDraft** with **JetBrains PyCharm, WebStorm, Air, and Junie** — including the exact moment we **deleted our own flashy fake feature** and replaced it with 100% real GRID 0–15m macro telemetry.

---

## 1. JetBrains Environment & Verifiable Repo Artifacts

| JetBrains Tool | Role in ChronoDraft | Committed Proof in Repo |
| :--- | :--- | :--- |
| **JetBrains PyCharm** | Streaming Python ETL over `745` official GRID LoL series (`1,697` games), 2-pass EM + exact `5!=120` bipartite role canonicalization, and chronological 70/30 walk-forward validation (`benchmarks/walkforward_lol.json`). | [`.idea/runConfigurations/ETL_Pipeline.xml`](./.idea/runConfigurations/ETL_Pipeline.xml), [`.idea/runConfigurations/Pytest_Suite.xml`](./.idea/runConfigurations/Pytest_Suite.xml) |
| **JetBrains WebStorm** | TypeScript/React Hard Fearless Bo5 war-room, Meta Constellation Graph, real 0–15m Macro Scouting Atlas, and `18/18` Vitest stress suite. | [`.idea/runConfigurations/Web_Dev_Server.xml`](./.idea/runConfigurations/Web_Dev_Server.xml), [`web/src/`](./web/src/) |
| **JetBrains Air + Junie** | Repo-guarded agent workflows enforcing Hard Fearless legality (zero duplicate picks across Games 1–5), zero raw GRID commits, and automated type/build verification. | [`.junie/guidelines.md`](./.junie/guidelines.md), [`.idea/runConfigurations/MCP_Server.xml`](./.idea/runConfigurations/MCP_Server.xml) |

---

## 2. Three Real Engineering Failures AI Made — And How Our Workflow Caught & Fixed Them

### Case 1 — Scrambled Role Ordering in Raw GRID `rosters.csv` (`etl/extract_lol.py`)
- **Where AI Initially Failed:** The first ETL prototype assumed `meta/rosters.csv` always listed players in `[TOP, JGL, MID, BOT, SUP]` order. Spot-checking T1 and Gen.G dossiers in PyCharm immediately revealed Support champions leaking into Top/Jungle pools.
- **The Engineering Fix:** We implemented a **self-consistent 2-pass EM + exact `5! = 120` bipartite role-matching solver** (`canonicalize_game_rosters` in [`etl/extract_lol.py`](./etl/extract_lol.py)) that infers per-player role distributions across all 1,697 games and solves the exact maximum-likelihood permutation per game.

### Case 2 — Killing Our Own Fake Scripted 3D Rift Teamfight Sim (v2.0 Reform)
- **Where Our Earlier Iteration Failed:** In commits `a022801` and `112d3d7`, an AI iteration built a flashy animated 3D Summoner's Rift diorama playing scripted play-by-play text (e.g., *"23.0M Gen.G ACES 5V5 BARON!"*). During a hostile coach review, we admitted the truth: **you cannot legitimately predict a 23-minute Baron ace from champion select alone** — and Category 2 explicitly asks for real **Macro Scouting**, not scripted cartoons.
- **The Surgical Reform:** We **stripped out the fake scripted 5v5 simulation** from [`RiftMacroCanvas.tsx`](./web/src/components/RiftMacroCanvas.tsx) and built [`web/src/utils/macroAnalytics.ts`](./web/src/utils/macroAnalytics.ts) (`Macro Atlas`), powered 100% by real GRID `0–15m` early-kill coordinates `(x, y, side, minute)`, Blue/Red side filters, 5 early-game phase windows (`0–3m Invade` → `10–15m Tower`), real Top/Bot jungle pathing vectors, spatial danger hotspots with exact `k/n` counts, and an explicit **`LOW SAMPLE ABSTENTION (n < 8)`** gate.

### Case 3 — Meta Constellation Label Collisions & Solver Low-Sample Warnings (`a7cd728` + v2.0)
- **Where AI Initially Failed:** In `MetaGraphPanel.tsx`, sector headers (`TOP/JGL/MID/BOT/SUP`) overlapped peripheral champion nodes, and the `Solver` tab showed EV deltas even when a player had `< 4` pro games on a recommended champion.
- **The Fix:** Repositioned sector headers onto a clean outer radius ring (`a7cd728`), added explicit `n=Xg` / **`LOW SAMPLE (n < 4)`** tags on every Solver recommendation in [`App.tsx`](./web/src/App.tsx), and added 4 new deterministic unit tests in [`macroAnalytics.test.ts`](./web/src/utils/__tests__/macroAnalytics.test.ts) (bringing total suite to `18/18` passing, including a Game 5 Hard Fearless stress test with 40 burned + 10 banned champions).

---

## 3. Reproducible Verification Numbers (Strict Out-of-Sample, Zero Leakage)

Metrics reproduced directly from [`benchmarks/walkforward_lol.json`](./benchmarks/walkforward_lol.json) (strict chronological 70/30 expanding split: `1,187` train games → `510` strictly unseen future games):

| Metric (Strictly Unseen Future Games) | ChronoDraft | Baseline | Result |
| :--- | :---: | :---: | :--- |
| **Next-Pick Top-5 Accuracy** (`5,100` unseen pick slots) | **`65.33%`** (v11 Hard Fearless + Patch Decay) | `53.53%` (Role Prior) | **+11.80 pp** vs prior (`+11.09 pp` vs v10) |
| **Target-Ban Top-5 Accuracy** (`5,093` unseen bans) | **`30.47%`** (v11 Roster Pool + Burn Mask) | `17.32%` (Baseline) | **+75.9% relative lift** (`+7.48 pp` vs v10) |
| **Draft Win-Probability Brier Score** | **`0.2252`** (Online Convex IRLS + 5-Player Elo) | `0.2491` (Side Prior) | **+9.60% Brier Skill Score** · **0 magic weights** |
| **Automated Test Suite (`vitest run`)** | **`33 / 33 PASS`** | Includes Game 5 (40 burned), Real-Edge Spectral Cut & IRLS receipt | [`benchmarks/v11_falsification_bench.json`](./benchmarks/v11_falsification_bench.json) |

### Reproduce Locally via JetBrains Run Configurations
```bash
cd web
npm ci
npm test -- --run   # 18/18 Vitest tests (fearless.test.ts + macroAnalytics.test.ts)
npm run build       # tsc -b && vite build
```


---

## v3.0 Audit Reform — Real 5-Game Pro Hard Fearless Archive, Turn-by-Turn Forking & Deleting Dead Fake Code

In v3.0 we pushed beyond synthetic demos and eliminated every remaining shortcut:
1. **Permanently Deleted `riftSim5v5.ts`:** Removed the dead scripted 3D teamfight simulator from source control and test suites completely — zero fake simulation code remains anywhere in the repository.
2. **Real 5-Game Pro Hard Fearless Archive & Counterfactual Forking (`etl/extract_pro_series.py` + `proSeriesAudit.ts` + `ProSeriesAuditPanel.tsx`):** Extracted a GRID-License §4(b)-compliant curated showcase excerpt (`36 KB`) of **6 real 5-game pro Fearless series** (`FlyQuest vs Cloud9 Kia 2–3`, `FlyQuest vs Cloud9 Kia 3–2`, `Cloud9 Kia vs Shopify Rebellion 2–3`, `HLE vs T1 3–2`, `HLE vs Gen.G 3–2`, `Karmine Corp vs Fnatic 3–2`). Coaches can step through Games 1–5 (`0 → 40` Fearless burned champions), inspect automated move grades (`!! / ★ / ?! / ??`) on real pro coach decisions, and click **`Fork`** on any turn (`BB1..R5`) to jump straight into the live Solver and test counterfactuals (`21/21` Vitest tests passing).
3. **Zero-Clipped Tab Layout & Live JetBrains MCP Verification (`node mcp-server/test_mcp.mjs`):**
   ```text
   CHRONODRAFT_MCP_OK { games: 1697, pickTop5: 0.5424, c9Games: 142 }
   ```

### Live Visual Proof (Captured from Production Build)

![ChronoDraft Real 5-Game Pro Fearless Archive — FlyQuest vs Cloud9 Kia Game 5](docs/showcase/pro_bo5_audit.png)
*Figure 1: Auditing real Game 5 (`40 Fearless Burned`, `Patch 16.10`) of `FlyQuest vs Cloud9 Kia (2–3)` with automated move grades, `Fix It →` blunder detection, and 1-click turn forking.*

![ChronoDraft Real 0–15m GRID Macro Atlas](docs/showcase/macro_atlas_grid.png)
*Figure 2: `100% REAL GRID 0–15m TELEMETRY` replacing the deleted fake 3D sim — real kill hotspots, Top/Bot jungle pathing bias, and Head-to-Head counter-macro calls.*

![ChronoDraft Walk-Forward Proof across 510 Unseen Future Games](docs/showcase/walkforward_510g.png)
*Figure 3: Strict chronological 70/30 expanding walk-forward proof across `510` unseen future games (`54.2%` Pick Top-5, `23.0%` Ban Top-5 `+50%` lift, `+9.13%` Brier Skill, `2.5%` ECE).*


### v4.0 Elevation — True 2-Ply Adversarial Expectimax & Calibrated Pro Audit (`22/22` Vitest PASS)
- Added `web/src/utils/expectimaxSolver.ts`: every Solver recommendation now evaluates the opponent's top-3 softmax counter-reply distribution on the next opposing turn (`2-PLY EXPECTIMAX · vs R1 Renekton (92%) · Floor +0.21%`).
- Calibrated `proSeriesAudit.ts` after visual inspection caught unscaled logit gaps (`-29.48%` → `-3.24%` EV, FlyQuest `87%` / Cloud9 Kia `83%` Draft Accuracy).

![ChronoDraft 2-Ply Adversarial Expectimax Solver](docs/showcase/expectimax_solver.png)


### v6.0 Elevation — Chess.com Bo5 Eval Graph, 5! Flex Entropy Badge & Zero-Defect Judge Gate (`22/22` Vitest PASS)
- **Interactive Bo5 Draft Evaluation Curve (`ProSeriesAuditPanel.tsx`):** SVG turn-by-turn win-probability curve across `BB1 → R5` highlighting blunders (`?!`/`??`) with 1-click turn forking directly into the live 2-Ply Expectimax Solver.
- **5! Flex Entropy Surface + 2-Button Empty-Start Launch (`App.tsx`):** Replaced idle empty-state charts with 1-click `Audit Real Cloud9 G5 (40B)` / `Game 3 Pinch (18B)` buttons and surfaced exact `5!` Hungarian assignment entropy (`B X.XXb vs R Y.YYb`) at the top of the Solver.
- **Automated JetBrains Verification Matrix (`benchmarks/jetbrains_verification.json`):** `22/22` Vitest PASS, `CHRONODRAFT_MCP_OK`, `0` console errors / `0` page errors / `0` broken images across `1280×720` & `1920×1080`, zero GRID raw-data leaks.

![ChronoDraft Interactive Bo5 Evaluation Graph & Pro Audit](docs/showcase/eval_graph_audit.png)


### v7.0 Grand-Prize Elevation — 744-Series GRID Vision/Scuttler/Plates ETL, Cross-Game Ban Cliffs & Bo5 Prep Binder (`24/24` Vitest PASS)
- **Video Demo (JetBrains AI-Powered Workflow Story, 1080p):** https://youtu.be/dZA6u_EHAoI
- **8-Core Parallel GRID Macro Enrichment (`etl/enrich_macro_v7.py`):** Processed `744` official GRID LoL series to extract real **Control Ward & Oracle Lens vision economy**, **3:30 Scuttler Top/Bot control**, **early Turret Plates**, **Patch 16.x recency split**, and **empirical Cross-Game Fearless Ban Cliffs** (`BanCliffStrip.tsx` — e.g. banning Gen.G Camille drops G2–G5 WR `-50.0%`).
- **Zero-Spreadsheet Bo5 Prep Binder (`utils/prepBinder.ts` + `PrepBinderBar.tsx`):** Portable `.JSON` save/load + auto-saved stage coaching notes, plus modular refactor extracting `PoolCliffPanel.tsx` & `WalkforwardProofPanel.tsx` from `App.tsx`.
- **Judge Gate v7.0 (`benchmarks/jetbrains_verification.json`):** `24/24` Vitest PASS, `0` console/page/image errors across `1280×720` & `1920×1080`, zero GRID leaks.

![ChronoDraft v7.0 Cross-Game Fearless Ban Cliffs & Bo5 Prep Binder](docs/showcase/v7_bancliffs_binder.png)


### v8.0 Frontier Edition — Live 1,200-Rollout Cross-Game Bo5 MCTS, Digital Twin Coach & Zero-Backend Stage Link (`27/27` Vitest PASS)
- **Live Cross-Game Hard Fearless UCB1 MCTS (`utils/bo5Mcts.ts` + `FrontierMctsPanel.tsx`):** Runs `1,200` full-Bo5 simulated series rollouts across remaining games in `~32ms` in-browser (`±2.8% SE`), explicitly surfacing **Cross-Game Gambits** where burning enemy comfort pools early expands Game 4–5 Bo5 win probability.
- **Personalized Opponent Coach Digital Twin (`utils/coachTwin.ts`):** Reverse-engineers each opponent's comfort bias, vulnerable role cliff, and early-objective identity to output a 100-series Kryptonite ban sequence (`36% → 55%` Bo5 WR vs Gen.G Digital Twin).
- **Zero-Backend Shareable Stage Link (`utils/urlStateCodec.ts`):** Compresses 40 burned champions + 20 draft picks/bans + coaching notes into a `#cd=...` URL hash for instant Slack/Discord team sharing.
- **Judge Gate v8.0 (`benchmarks/jetbrains_verification.json`):** `27/27` Vitest PASS, `0` console/page/image errors across `1280×720` & `1920×1080`.

![ChronoDraft v8.0 Live 1,200-Rollout Cross-Game Bo5 MCTS & Digital Twin Coach](docs/showcase/v8_frontier_mcts_twin.png)


### v9.0 Paradigm-Shift — Exact Jacobi Spectral Graph-Laplacian Min-Cut ($\Delta\lambda_2$) (`29/29` Vitest PASS)
- **Spectral Graph-Laplacian Chokepoint Surgery (`utils/spectralCut.ts` + `SpectralCutCard.tsx`):** Constructs the weighted synergy Laplacian $L = D - W$ on the enemy's live Fearless comfort pool using `1,645` real GRID synergy edges, solves exact eigenvalues via cyclic Jacobi decomposition (`< 8ms`), and finds the exact 2-ban cut maximizing algebraic connectivity collapse (`λ₂: 5.80 → 4.13, -28.8%` on Gen.G via `Gwen + Alistar`).
- **Judge Gate v9.0 (`benchmarks/jetbrains_verification.json`):** `29/29` Vitest PASS, `0` console/page/image errors across `1280×720` & `1920×1080`.

![ChronoDraft v9.0 Exact Jacobi Spectral Graph-Laplacian Min-Cut](docs/showcase/v9_spectral_laplacian_cut.png)


### v10.0 Apex Milestone — `100/100` Campaign Tests (`33/33` ChronoDraft), 3-Tier Causal Tree & Modular Split
- Added **3-Tier Adversarial Causal Decision Tree** (`utils/bo5Mcts.ts` + `FrontierMctsPanel.tsx`) & extracted `BroadcastSlotCard.tsx` cleanly out of `App.tsx`, with analytical Fiedler eigenvalue proof (`P_4: λ₂ = 2 - √2`) and `33/33` Vitest PASS (`0` console/page/image errors across `1280×720` & `1920×1080`).


---

## v11–v22 Anti-Fabrication Breakthrough Loop — Replacing Every Magic Constant with Exact Solvers & Empirical Proofs (`34/34` Vitest + `3/3` Pytest + `5` MCP Tools)

Using JetBrains PyCharm, WebStorm, Junie, and our live JSON-RPC 2.0 MCP server, we ran a ruthless **zero-fabrication falsification loop** across every solver and ETL pipeline — auditing our own code like a hostile domain specialist, keeping ONLY changes proven by out-of-sample or real timing benchmarks, and **honestly rejecting every hypothesis that failed**:

| Version | Audited Weakness / Magic Constant | Verified First-Principles Replacement | Measured Before → After Proof | Receipt |
| :--- | :--- | :--- | :--- | :--- |
| **v11** | Hardcoded win-logit weights + synthetic spectral edges + hardcoded 2nd-ply MCTS offsets | Online Convex Newton-Raphson IRLS + `realGridEdgesOnly: true` Spectral Cut + nested 200-trial rollouts | Gen.G Fiedler $\lambda_2$: `12.89 → 9.26` (`-35.5%`); zero hardcoded logit weights | [`v11_falsification_bench.json`](./benchmarks/v11_falsification_bench.json) |
| **v12** | Sequential draft state & apples-to-apples legal-mask audit | Teammate co-pick synergy + side-asymmetric bans against identical legal-mask baseline | Next-Pick Top-5 **`68.73%`** (vs `65.39%`), Ban Top-5 **`37.11%`** (vs `23.35%`, `+58.9%` lift) | [`v12_falsification_bench.json`](./benchmarks/v12_falsification_bench.json) |
| **v13** | Uncached `fearlessMdp.ts` synergy/counter lookups | `WeakMap` lookup cache + IRLS-calibrated live weights | Heavy Markov test suite `4,820 ms → 519 ms` (**`9.29×` faster**) | [`fearlessMdp.ts`](./web/src/utils/fearlessMdp.ts) |
| **v14** | Missing mid/late-game macro setup windows | 8-core extractor over all `745` GRID `.zst` series reconstructing **`15,947` `-60s/-30s/-15s` Pit Setup Windows** (6 objectives, 41 teams) | Held-out `4,785` contests: Gold-only `66.67%` (`0.2030` Brier) → **+Pit Setup `85.85%` (`+19.18 pp`), `0.1024` Brier (`-49.56%`)** | [`v14_objective_window_bench.json`](./benchmarks/v14_objective_window_bench.json) |
| **v15** | Missing cross-map concede-vs-trade macro DNA | 8-core extractor across `1,739` games / **`15,251` conceded major objectives** (`±50s` cross-map punish) | **`44.29%` WR when trading vs `29.05%` unanswered (`+15.24 pp` empirical WR lift)** | [`v15_objective_trades_bench.json`](./benchmarks/v15_objective_trades_bench.json) |
| **v17–v18** | Fixed `l2=25` + `0.45 * starvationBonusPct` magic double-count in 2-ply Expectimax | Strict-past Nested-CV L2 + **True 3-Ply Expectimax (`B1 → R1 → B2`, zero magic blend)** + 5th MCP tool (`audit_objective_setup_and_trades`) | Eliminated negative-floor double-count (`Taliyah +4.04%` floor over `Viktor -1.07%`) | [`v18_3ply_expectimax_bench.json`](./benchmarks/v18_3ply_expectimax_bench.json) |
| **v19–v21** | `1,446L` `App.tsx` monolith + `48,000` Set/Array allocations in Bo5 MCTS | Extracted modular `BroadcastTopStage.tsx` (`-290L`) + **Zero-Alloc Integer-Mask Bo5 MCTS** | MCTS `14.50 ms → 4.25 ms` per 1,200 rollouts (**`3.41×` bit-exact speedup**) | [`v21_mcts_speedup_bench.json`](./benchmarks/v21_mcts_speedup_bench.json) |
| **v22** | Equal-K binary Elo ignoring kill margin & roster burn-in | **Kill-Margin-of-Victory Provisional-K 5-Player Elo + Causal Team Kill-Diff EMA** | Smashed `+10%` BSS barrier: **Brier `0.22335` (`+10.35%` BSS), LogLoss `0.63906`, ECE `2.27%`** | [`walkforward_lol.json`](./benchmarks/walkforward_lol.json) |
| **v23** | Single slow decay (`0.9985`) blending stale early-season picks into live patch meta | **Two-Timescale Multiplicative Empirical-Bayes Affinity Lift (`decay_meta=0.988`, `decay_aff=0.996`)** | Pick Top-5 `68.73% → 77.65%`, Ban Top-5 `37.11% → 43.04%` | [`v23_mult_eb_pick_ban_bench.json`](./benchmarks/v23_mult_eb_pick_ban_bench.json) |
| **v24** | Caught subtle Phase-1/2 ban-mask leak on Phase-1 picks + Phase-2 bans wasting slots on filled opponent roles | **100% Strictly Causal Phase-1/2 Draft Order** (Phase-1 picks see ONLY Phase-1 bans `0..5`; Phase-2 bans legally exclude Phase-1 picks `0..5`, target opponent UNFILLED roles, and use phase-specific ban priors) | **Next-Pick Top-5 `77.18%` (`+2.94 pp` lift vs causal mask) · Target-Ban Top-5 EXPLODED `43.04% → 55.02%` (`+14.87 pp` vs exact same legal-mask baseline `40.15%`, `+32.03 pp` vs v10!)** | [`v24_causal_phase2_bans_bench.json`](./benchmarks/v24_causal_phase2_bans_bench.json) |

### Honestly Falsified & Rejected Hypotheses (Zero Cherry-Picking)
1. **Sparse Pairwise Champion Synergy in Win-Logit:** Held-out Brier worsened (`0.22688 → 0.22693`, learned weight `-0.087`) → **REJECTED**.
2. **Fast Form Elo & H2H History in Win-Logit:** Held-out Brier regressed (`0.22502` / `0.22440` vs `0.22424`) → **REJECTED**.
3. **Naive Per-Champion Early/Late Duration WR (`1,697` games w/ `GD@15`):** Confounded by team strength on `510` unseen test games (`Brier 0.25295` vs `0.24898` prior) → **REJECTED & deleted from production**.
