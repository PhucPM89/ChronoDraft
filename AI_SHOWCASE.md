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
| **Next-Pick Top-5 Accuracy** (`5,100` unseen pick slots) | **`54.24%`** | `51.12%` (Role Prior) | **+3.12 pp** on unseen drafts |
| **Target-Ban Top-5 Accuracy** (`5,093` unseen bans) | **`22.99%`** | `15.33%` (Baseline) | **+50.0% relative lift** |
| **Draft Win-Probability Brier Score** | **`0.2264`** | `0.2491` (Side Prior) | **+9.13% Brier Skill Score** · **`2.5%` ECE** |
| **Automated Test Suite (`vitest run`)** | **`18 / 18 PASS`** | Includes Game 5 (40 burned) + Abstention | CI + GitHub Pages Green |

### Reproduce Locally via JetBrains Run Configurations
```bash
cd web
npm ci
npm test -- --run   # 18/18 Vitest tests (fearless.test.ts + macroAnalytics.test.ts)
npm run build       # tsc -b && vite build
```
