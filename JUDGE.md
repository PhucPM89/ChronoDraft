# ChronoDraft v25.0 — 30-Second Judge Fast-Path (Category 2: League of Legends)

> **Cloud9 × JetBrains: Sky's The Limit Hackathon 2026**
> **Live Demo:** **[https://phucpm89.github.io/ChronoDraft/](https://phucpm89.github.io/ChronoDraft/)** · **JetBrains Workflow Story:** [`AI_SHOWCASE.md`](./AI_SHOWCASE.md)

---

## 1. 4 Clicks to Verify Why ChronoDraft Leads Category 2

1. **Click `Game 3 Pinch Demo` (top bar — `0–10s`):**
   - Launches a 1–1 Hard Fearless Game 3 at **B1 Pick** (`18` burned champions) with **True 3-Ply Adversarial Expectimax** (`our move → opponent softmax reply → our optimal counter-reply`, zero hardcoded starvation double-count!) and **Exact $5! = 120$ Bipartite Flex Role Solver**.
   - Click any recommendation to watch the Bo5 Markov trajectory & Stockfish-style move grades (`!! / ★ / ?! / ??`) recalculate live (`9.29×` cached speedup).
2. **Click `MCTS Lab` (`10–15s`):**
   - Runs **1,200 full-Bo5 Hard Fearless rollouts in `4.25 ms`** (`3.41×` bit-exact zero-alloc integer-mask speedup) + **Exact Jacobi Spectral Graph-Laplacian Min-Cut** strictly on real GRID synergy edges (Gen.G Fiedler $\lambda_2$: `12.89 → 9.26`, `-35.5%`).
3. **Click `Macro Atlas` (`15–22s`):**
   - Inspect **`15,947` reconstructed `-60s / -30s / -15s` Pre-Objective Setup Windows** across all 6 objectives (Dragon, Voidgrub, Herald, Baron, Atakhan, Elder) from all `745` official GRID `.zst` series — proven out-of-sample on `4,785` held-out contests: Gold-only `66.67%` (`0.2030` Brier) → **+Pit Setup `85.85%` Acc (`+19.18 pp`), `0.1024` Brier (`-49.56%` Brier!)**.
   - Directly below: **Cross-Map Objective Trade DNA (`±50s`)** across `1,739` games / `15,251` conceded major objectives (**`44.29%` WR when trading vs `29.05%` unanswered = `+15.24 pp` empirical WR lift**).
4. **Click `70/30 Proof` (`22–30s`):**
   - 100% strictly causal Phase-1/2 chronological walk-forward across **`510` unseen future GRID games** (`1,187` train, zero future leakage):
     - **Next-Pick Top-5 (`5,100` slots):** **`77.18%`** vs `74.24%` causal legal-mask baseline (**`+2.94 pp`**, `+22.94 pp` vs v10)
     - **Target-Ban Top-5 (`5,093` bans):** **`55.02%`** vs `40.15%` causal legal-mask baseline (**`+14.87 pp`**, Phase 1 `62.1%` / Phase 2 `44.4%`, `+32.03 pp` vs v10!)
     - **Draft Win-Prob (Kill-Margin Provisional-K 5-Player Elo + IRLS):** **`0.22335` Brier (`+10.35%` BSS · `0.63906` LogLoss · `2.27%` ECE)**

---

## 2. Reproducible Engineering Verification (<60s)
```bash
python -m pytest -v etl/tests/               # 3/3 Pytest PASS
cd web && npm ci && npm test -- --run && npm run build  # 34/34 Vitest PASS + strict tsc build
cd .. && node mcp-server/test_mcp.mjs        # 5/5 JetBrains MCP JSON-RPC 2.0 tools PASS
```
- **Receipts:** [`walkforward_lol.json`](./benchmarks/walkforward_lol.json), [`v14_objective_window_bench.json`](./benchmarks/v14_objective_window_bench.json), [`v15_objective_trades_bench.json`](./benchmarks/v15_objective_trades_bench.json), [`v18_3ply_expectimax_bench.json`](./benchmarks/v18_3ply_expectimax_bench.json), [`v21_mcts_speedup_bench.json`](./benchmarks/v21_mcts_speedup_bench.json), [`v24_causal_phase2_bans_bench.json`](./benchmarks/v24_causal_phase2_bans_bench.json).
- **CI:** [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) enforces Zero-GRID-Leak Guard + Pytest + Vitest + 5-Tool MCP + Vite build.
