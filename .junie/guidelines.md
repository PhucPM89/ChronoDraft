# ChronoDraft — JetBrains Junie & AI Assistant Engineering Guidelines

## Architecture & Invariants
- **Category 2 (League of Legends Draft & Bo5 Hard Fearless Intelligence)** for Cloud9 × JetBrains Sky's The Limit Hackathon 2026.
- **Zero-Raw-Data Rule:** Raw GRID `.jsonl.zst` and `meta/*.csv` files live strictly outside Git in `STL_DATA_DIR` (`D:\Hackathon-Cloud9-Data\grid-starter`). NEVER copy or commit raw GRID files into this repository.
- **Shift-Left Math First:** All combinatorial solvers (`web/src/utils/flexSolver.ts` exact 5!=120 bipartite flex assignment, `web/src/utils/fearlessMdp.ts` Bo5 Hard Fearless backward-induction Markov value function $V(g, s_B, s_R, \mathcal{B})$) MUST be pure deterministic TypeScript functions covered by Vitest before wiring into React UI.
- **Out-of-Sample Honesty:** Never evaluate draft models in-sample. `etl/extract_lol.py` enforces strict chronological 70/30 walk-forward backtesting (`benchmarks/walkforward_lol.json`).

## Verification Gates
1. Python ETL tests: `python -m pytest -v etl/tests/`
2. Frontend engine tests: `cd web && npm test`
3. MCP Server JSON-RPC 2.0 tests: `node mcp-server/test_mcp.mjs`
4. TypeScript + production bundle: `cd web && npm run build`
