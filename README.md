# ChronoDraft — Bo5 Hard Fearless Markov Solver & GRID LoL Macro War Room

> **Category 2 (League of Legends) — Cloud9 × JetBrains: Sky's The Limit Hackathon 2026**
> **"Win Game 5 in Game 1."**

![ChronoDraft Hard Fearless War Room with Exact Spectral Laplacian Min-Cut and 1,200-Rollout Bo5 MCTS](./docs/hero.png)

**[▶ Launch Live App](https://phucpm89.github.io/ChronoDraft/)** · **[Watch 3-Min Demo Video](https://youtu.be/q09Epecp6os)** · **[30-Second Judge Fast-Path](./JUDGE.md)** · **[JetBrains AI Workflow Story ($1,000 Bonus)](./AI_SHOWCASE.md)** · **[JetBrains Bonus Video](https://youtu.be/dZA6u_EHAoI)**

---

## Verified Strict Out-of-Sample & Macro Benchmarks (Zero Future Leakage)

Backed by **745 official GRID LoL series (`1,697` games · `41` pro teams including `142` Cloud9 Kia games · `150` champions · `1,645` synergies · `15,947` reconstructed objective setup windows)**. Every predictive model is evaluated chronologically (`games < t` strictly predict `game t`) with **zero hardcoded logit weights**:

| Verified Out-of-Sample Benchmark | ChronoDraft (v24.0) | Fair Baseline | Result | Receipt |
| :--- | :---: | :---: | :--- | :--- |
| **Next-Pick Top-5 Accuracy** (`5,100` unseen slots, `510` future games) | **`77.18%`** | `74.24%` (strictly causal legal mask) | **`+2.94 pp` (`+22.94 pp` vs v10)** | [`v24_causal_phase2_bans_bench.json`](./benchmarks/v24_causal_phase2_bans_bench.json) |
| **Target-Ban Top-5 Accuracy** (`5,093` unseen bans, `510` future games) | **`55.02%`** | `40.15%` (strictly causal legal mask) | **`+14.87 pp` (`+32.03 pp` vs v10 · Ph1 `62.1%` / Ph2 `44.4%`)** | [`v24_causal_phase2_bans_bench.json`](./benchmarks/v24_causal_phase2_bans_bench.json) |
| **Draft Win-Prob Brier (Kill-Margin Provisional-K IRLS + 5-Player Elo)** | **`0.22335`** | `0.24912` (Side Prior) | **`+10.35%` BSS · `0.63906` LogLoss · `2.27%` ECE** | [`walkforward_lol.json`](./benchmarks/walkforward_lol.json) |
| **Objective Secure Prediction (`-60s/-30s/-15s` Pit Setup, `4,785` held-out)** | **`85.85%` Acc (`0.1024` Brier)** | `66.67%` Acc (`0.2030` Gold-only) | **`+19.18 pp` Acc · `-49.56%` Brier** | [`v14_objective_window_bench.json`](./benchmarks/v14_objective_window_bench.json) |
| **Cross-Map Objective Trade DNA (`1,739` games, `15,251` conceded)** | **`44.29%` WR (traded `±50s`)** | `29.05%` WR (unanswered) | **`+15.24 pp` empirical WR lift** | [`v15_objective_trades_bench.json`](./benchmarks/v15_objective_trades_bench.json) |
| **True 3-Ply Expectimax + Zero-Alloc Bo5 MCTS (`WeakMap` + Int Mask)** | **`4.25 ms` MCTS · `519 ms` MDP** | `14.50 ms` MCTS · `4,820 ms` MDP | **`3.41×` MCTS · `9.29×` MDP (bit-exact)** | [`v21_mcts_speedup_bench.json`](./benchmarks/v21_mcts_speedup_bench.json) |
| **Automated Verification Suite** (`Vitest + Pytest + 5-Tool MCP + CI`) | **`34/34` TS + `3/3` Py + `5` MCP** | Zero raw GRID files committed | **CI + GitHub Pages GREEN** | [`.github/workflows/`](./.github/workflows/) |

---

## Real GRID `-60s / -30s / -15s` Pre-Objective Setup Windows (`Macro Atlas`)

![ChronoDraft Macro Atlas showing -60s / -30s / -15s Pre-Objective Setup Windows for Dragon, Voidgrub, Herald, Baron, Atakhan and Elder](./docs/macro_windows.png)

Extracted directly from all **745 official GRID `.zst` series (`15,947` objective takes)** across Dragon, Voidgrub, Rift Herald, Baron, Atakhan, and Elder Dragon:
- **Exact River Pit Presence Ramp (`-60s → -30s → -15s`):** Average players within 2,800 units of the pit, First-Mover River Arrival Rate (`-30s`), Gold Diff at `-30s`, Contested Skirmish Rate, and Deficit Steal Rate (`< -1,000g`).
- **0–15m Early Macro Telemetry:** Verified Summoner's Rift `(0..14870)` early kill heatmap, 3:30 Scuttler Top/Bot priority, Vision Economy (`Control Wards/g`, `Oracle Lens/g`), Turret Plates, and automatic `LOW SAMPLE` abstention.

---

## Core Bo5 Hard Fearless Engines

1. **Exact Bo5 Backward-Induction Markov + IRLS-Calibrated Live Solver (`fearlessMdp.ts`):**
   - Solves $V(g, s_B, s_R, \mathcal{B})$ across Games 1–5 with **☠ Poison-Pill Pool-Collapse** detection and exact IRLS weights learned from `1,697` official GRID games.
2. **Exact Jacobi Spectral Graph-Laplacian Min-Cut (`spectralCut.ts`):**
   - Operates strictly on real GRID synergy edges (`realGridEdgesOnly: true`), computing the exact 2-ban fracture that maximally drops algebraic connectivity (e.g., Gen.G Fiedler $\lambda_2$: `12.89 → 9.26`, `-35.5%`).
3. **True 3-Ply Expectimax + 1,200-Rollout Cross-Game Bo5 MCTS + 400-Series Coach Digital Twin (`expectimaxSolver.ts`, `bo5Mcts.ts`, `coachTwin.ts`):**
   - Exact 3-ply lookahead (`our move → softmax opp reply → our best counter-reply`, zero magic starvation double-count), nested conditional rollouts, and deterministic 400-series Hard Fearless Kryptonite discovery.
4. **Self-Consistent 2-Pass EM Role Canonicalizer (`etl/extract_lol.py`) & 5-Tool JetBrains MCP Server (`mcp-server/server.mjs` including `audit_objective_setup_and_trades`).**

---

## Quickstart & Verification

```bash
# 1. Frontend test suite (34/34 Vitest) & production build
cd web
npm ci
npm test -- --run
npm run build

# 2. Python ETL tests (3/3 Pytest)
cd ..
python -m pytest etl/tests -q

# 3. JetBrains MCP server self-test
node mcp-server/test_mcp.mjs
```
