"""ChronoDraft v14.0 — Real GRID Pre-Objective Setup Windows (-60s / -30s / -15s) Extractor & Out-of-Sample Proof.

Streams all official GRID LoL events_*_grid.jsonl.zst series across 8 CPU cores to reconstruct
real Summoner's Rift objective contests (Dragon, Voidgrub, Herald, Baron, Atakhan, Elder):
- Pit presence at -60s, -30s, -15s (players within 2,800 units of objective pit)
- First-mover river setup rate (strictly more players in pit zone at -30s)
- Gold state at objective & Deficit Take Rate (secured while behind >= 1,000g)
- Pre-objective skirmish/contest rate (kill within [-45s, +15s])
- Strict chronological 70/30 out-of-sample logistic falsification benchmark:
  Does -60s/-30s/-15s Pit Presence strictly beat Gold Diff alone in predicting objective secures?

GRID License Compliance:
- Reads raw GRID .zst strictly from external STL_DATA_DIR (never committed).
- Writes ONLY aggregated team-level summaries into web/public/data/teams/*.json
  and aggregate benchmark receipt into benchmarks/v14_objective_window_bench.json.
"""

from __future__ import annotations

import json
import math
import os
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

import zstandard as zstd

DRAGON_PIT = (9866.0, 4414.0)
BARON_PIT = (5007.0, 10471.0)
PIT_RADIUS_SQ = 2800.0 * 2800.0

OBJ_TOKENS = (
    b"slayBaron",
    b"slayRiftHerald",
    b"slayVoidGrub",
    b"slayAtakhan",
    b"slayElder",
    b"Drake",
    b"slayDragon",
)


def classify_objective(etype: str) -> Optional[str]:
    if etype == "player-completed-slayBaron":
        return "baron"
    if etype == "player-completed-slayRiftHerald":
        return "herald"
    if etype == "player-completed-slayVoidGrub":
        return "voidgrub"
    if "Atakhan" in etype and "completed-slay" in etype:
        return "atakhan"
    if "Elder" in etype and "completed-slay" in etype:
        return "elder"
    if "completed-slay" in etype and ("Drake" in etype or etype.endswith("slayDragon")):
        return "dragon"
    return None


def count_near_pit(positions: List[Tuple[float, float]], pit: Tuple[float, float]) -> int:
    px, py = pit
    c = 0
    for x, y in positions:
        dx = x - px
        dy = y - py
        if dx * dx + dy * dy <= PIT_RADIUS_SQ:
            c += 1
    return c


def nearest_snapshot(snaps: List[Tuple[int, Dict[str, int], Dict[str, List[Tuple[float, float]]]]], target_sec: int):
    best = None
    best_diff = 999999
    for s in snaps:
        d = abs(s[0] - target_sec)
        if d < best_diff:
            best_diff = d
            best = s
    if best is not None and best_diff <= 14:
        return best
    return None


def process_series_objectives(args: Tuple[str, Set[str]]) -> Dict[str, Any]:
    zst_str, target_ids = args
    dctx = zstd.ZstdDecompressor()

    # Per-game snapshot ring buffer & kill timestamps
    snaps: List[Tuple[int, Dict[str, int], Dict[str, List[Tuple[float, float]]]]] = []
    last_snap_sec = -999
    kill_secs: List[int] = []
    last_obj_sec: Dict[str, int] = {}
    records: List[Dict[str, Any]] = []

    def reset_game():
        nonlocal snaps, last_snap_sec, kill_secs, last_obj_sec
        snaps = []
        last_snap_sec = -999
        kill_secs = []
        last_obj_sec = {}

    with open(zst_str, "rb") as fh:
        with dctx.stream_reader(fh) as reader:
            buf = b""
            while True:
                chunk = reader.read(1048576)
                if not chunk:
                    break
                buf += chunk
                lines = buf.split(b"\n")
                buf = lines[-1]
                for line in lines[:-1]:
                    if not line:
                        continue
                    has_obj = any(tok in line for tok in OBJ_TOKENS)
                    has_kill = b"player-killed-player" in line
                    has_start = b"started-game" in line
                    # Sample periodic snapshots from common events (item purchase / ability / level)
                    has_pos = b'"position"' in line
                    if not (has_obj or has_kill or has_start or has_pos):
                        continue
                    try:
                        obj = json.loads(line)
                    except Exception:
                        continue
                    for ev in obj.get("events", []):
                        et = ev.get("type", "")
                        if et in ("series-started-game", "tournament-started-game"):
                            reset_game()
                            continue

                        ss_games = (ev.get("seriesState") or {}).get("games") or []
                        g_state = ss_games[-1] if ss_games else None
                        sec = None
                        if g_state:
                            clk = g_state.get("clock") or {}
                            sec = clk.get("currentSeconds")
                        if sec is None:
                            continue

                        if et == "player-killed-player":
                            kill_secs.append(int(sec))

                        # Record lightweight snapshot every >= 5 game-seconds when teams/positions exist
                        if g_state and (sec - last_snap_sec >= 5 or has_obj):
                            teams = g_state.get("teams") or []
                            if len(teams) == 2:
                                t_gold: Dict[str, int] = {}
                                t_pos: Dict[str, List[Tuple[float, float]]] = {}
                                valid_pos = False
                                for tm in teams:
                                    tid = str(tm.get("id", ""))
                                    nw = int(tm.get("netWorth") or tm.get("totalMoneyEarned") or 0)
                                    t_gold[tid] = nw
                                    pts: List[Tuple[float, float]] = []
                                    for pl in tm.get("players") or []:
                                        pos = pl.get("position")
                                        if pos and pos.get("x") is not None and pos.get("y") is not None:
                                            pts.append((float(pos["x"]), float(pos["y"])))
                                            valid_pos = True
                                    t_pos[tid] = pts
                                if valid_pos:
                                    snaps.append((int(sec), t_gold, t_pos))
                                    last_snap_sec = int(sec)
                                    if len(snaps) > 220:
                                        snaps = snaps[-180:]

                        obj_kind = classify_objective(et)
                        if obj_kind is None:
                            continue
                        # Deduplicate slayDragon/slay*Drake (<=4s) and Voidgrub bursts (<=30s)
                        dedup_gap = 30 if obj_kind == "voidgrub" else 4
                        if sec - last_obj_sec.get(obj_kind, -999) <= dedup_gap:
                            continue
                        last_obj_sec[obj_kind] = int(sec)

                        taker_tid = str(
                            (ev.get("actor") or {}).get("state", {}).get("teamId")
                            or (ev.get("actor") or {}).get("id")
                            or ""
                        )
                        if not snaps:
                            continue
                        cur_snap = snaps[-1]
                        tids = list(cur_snap[1].keys())
                        if len(tids) != 2 or taker_tid not in cur_snap[1]:
                            continue
                        opp_tid = tids[1] if tids[0] == taker_tid else tids[0]

                        if obj_kind in ("dragon", "elder"):
                            pit = DRAGON_PIT
                        elif obj_kind in ("baron", "herald", "voidgrub"):
                            pit = BARON_PIT
                        else:
                            # Atakhan: use nearest pit to taker's centroid
                            tpts = cur_snap[2].get(taker_tid, [])
                            if tpts:
                                cx = sum(p[0] for p in tpts) / len(tpts)
                                cy = sum(p[1] for p in tpts) / len(tpts)
                                d_dr = (cx - DRAGON_PIT[0]) ** 2 + (cy - DRAGON_PIT[1]) ** 2
                                d_ba = (cx - BARON_PIT[0]) ** 2 + (cy - BARON_PIT[1]) ** 2
                                pit = DRAGON_PIT if d_dr <= d_ba else BARON_PIT
                            else:
                                pit = BARON_PIT

                        s60 = nearest_snapshot(snaps, int(sec) - 60)
                        s30 = nearest_snapshot(snaps, int(sec) - 30)
                        s15 = nearest_snapshot(snaps, int(sec) - 15)
                        if s30 is None or s15 is None:
                            continue

                        def near(snap, tid):
                            return count_near_pit(snap[2].get(tid, []), pit) if snap else 0

                        t_n60 = near(s60, taker_tid) if s60 else near(s30, taker_tid)
                        o_n60 = near(s60, opp_tid) if s60 else near(s30, opp_tid)
                        t_n30 = near(s30, taker_tid)
                        o_n30 = near(s30, opp_tid)
                        t_n15 = near(s15, taker_tid)
                        o_n15 = near(s15, opp_tid)
                        g_diff_30 = s30[1].get(taker_tid, 0) - s30[1].get(opp_tid, 0)
                        g_diff_0 = cur_snap[1].get(taker_tid, 0) - cur_snap[1].get(opp_tid, 0)
                        contested = any(int(sec) - 45 <= ks <= int(sec) + 15 for ks in kill_secs)

                        records.append({
                            "seriesFile": os.path.basename(zst_str),
                            "sec": int(sec),
                            "kind": obj_kind,
                            "taker": taker_tid,
                            "opp": opp_tid,
                            "t_n60": t_n60,
                            "o_n60": o_n60,
                            "t_n30": t_n30,
                            "o_n30": o_n30,
                            "t_n15": t_n15,
                            "o_n15": o_n15,
                            "g_diff_30": g_diff_30,
                            "g_diff_0": g_diff_0,
                            "contested": contested,
                        })

    return {"records": records}


def _solve_linear(A: List[List[float]], b: List[float]) -> List[float]:
    n = len(b)
    M = [A[i][:] + [b[i]] for i in range(n)]
    for c in range(n):
        piv = max(range(c, n), key=lambda r: abs(M[r][c]))
        M[c], M[piv] = M[piv], M[c]
        d = M[c][c]
        if abs(d) < 1e-12:
            continue
        for j in range(c, n + 1):
            M[c][j] /= d
        for r in range(n):
            if r == c:
                continue
            f = M[r][c]
            for j in range(c, n + 1):
                M[r][j] -= f * M[c][j]
    return [M[i][n] for i in range(n)]


def fit_irls(X: List[List[float]], Y: List[float], l2: float = 10.0, iters: int = 8) -> List[float]:
    d = len(X[0])
    w = [0.0] * d
    for _ in range(iters):
        H = [[0.0] * d for _ in range(d)]
        g = [0.0] * d
        for x, y in zip(X, Y):
            z = max(-8.0, min(8.0, sum(w[i] * x[i] for i in range(d))))
            p = 1.0 / (1.0 + math.exp(-z))
            wt = max(1e-4, p * (1.0 - p))
            err = y - p
            for i in range(d):
                g[i] += err * x[i]
                for j in range(d):
                    H[i][j] += wt * x[i] * x[j]
        for i in range(1, d):
            H[i][i] += l2
            g[i] -= l2 * w[i]
        step = _solve_linear(H, g)
        for i in range(d):
            w[i] += step[i]
    return w


def main() -> None:
    data_dir = Path(os.environ.get("STL_DATA_DIR", r"D:\Hackathon-Cloud9-Data\grid-starter"))
    teams_dir = Path(r"D:\ChronoDraft\web\public\data\teams")
    bench_out = Path(r"D:\ChronoDraft\benchmarks\v14_objective_window_bench.json")

    target_ids = {p.stem for p in teams_dir.glob("*.json")}
    zst_files = sorted((data_dir / "lol").glob("events_*_grid.jsonl.zst"))
    tasks = [(str(zf), target_ids) for zf in zst_files]

    all_records: List[Dict[str, Any]] = []
    max_workers = max(2, min(8, os.cpu_count() or 4))
    with ProcessPoolExecutor(max_workers=max_workers) as pool:
        for res in pool.map(process_series_objectives, tasks, chunksize=8):
            all_records.extend(res["records"])

    print(f"Extracted {len(all_records)} real objective setup windows across {len(zst_files)} GRID series.")

    # 1. Strict 70/30 out-of-sample falsification benchmark:
    # Predict whether team A (canonical lower team ID to avoid label bias) secures the objective!
    X_gold, X_full, Y = [], [], []
    for r in all_records:
        # Canonicalize order deterministically by team ID string so y in {0,1} is balanced ~50/50
        tA = min(r["taker"], r["opp"])
        sign = 1.0 if r["taker"] == tA else -1.0
        y = 1.0 if sign > 0 else 0.0
        gd30 = (sign * r["g_diff_30"]) / 2000.0
        d60 = sign * (r["t_n60"] - r["o_n60"])
        d30 = sign * (r["t_n30"] - r["o_n30"])
        d15 = sign * (r["t_n15"] - r["o_n15"])
        X_gold.append([1.0, gd30])
        X_full.append([1.0, gd30, d60, d30, d15])
        Y.append(y)

    split = int(len(Y) * 0.70)
    w_gold = fit_irls(X_gold[:split], Y[:split], l2=10.0)
    w_full = fit_irls(X_full[:split], Y[:split], l2=10.0)

    def eval_lr(X_te, Y_te, w):
        brier = ll = acc = 0.0
        for x, y in zip(X_te, Y_te):
            z = max(-8.0, min(8.0, sum(w[i] * x[i] for i in range(len(w)))))
            p = 1.0 / (1.0 + math.exp(-z))
            brier += (p - y) ** 2
            ll += -(y * math.log(max(1e-6, p)) + (1 - y) * math.log(max(1e-6, 1 - p)))
            if (p >= 0.5 and y > 0.5) or (p < 0.5 and y < 0.5):
                acc += 1.0
        n = max(1, len(Y_te))
        return {"brier": round(brier / n, 5), "logloss": round(ll / n, 5), "accuracy": round(acc / n, 4)}

    m_gold = eval_lr(X_gold[split:], Y[split:], w_gold)
    m_full = eval_lr(X_full[split:], Y[split:], w_full)
    bss_gain_pct = round((1.0 - m_full["brier"] / max(1e-6, m_gold["brier"])) * 100.0, 2)

    bench = {
        "version": "v14.0-objective-setup-windows-60s-30s-15s",
        "seriesParsed": len(zst_files),
        "totalObjectiveWindows": len(all_records),
        "trainWindows": split,
        "heldOutTestWindows": len(Y) - split,
        "goldOnlyModel": {**m_gold, "weights": [round(v, 4) for v in w_gold]},
        "goldPlusSetup60_30_15Model": {
            **m_full,
            "brierReductionVsGoldOnlyPct": bss_gain_pct,
            "accuracyGainPctPoints": round((m_full["accuracy"] - m_gold["accuracy"]) * 100.0, 2),
            "weights_bias_gold30_pit60_pit30_pit15": [round(v, 4) for v in w_full],
        },
    }
    bench_out.write_text(json.dumps(bench, indent=2), encoding="utf-8")
    print("OBJECTIVE_WINDOW_BENCH:", json.dumps(bench, indent=2))

    # 2. Aggregate per-team objective setup windows and write into web/public/data/teams/*.json
    by_team: Dict[str, Dict[str, List[Dict[str, Any]]]] = defaultdict(lambda: defaultdict(list))
    for r in all_records:
        if r["taker"] in target_ids:
            by_team[r["taker"]][r["kind"]].append({"won": True, **r})
        if r["opp"] in target_ids:
            by_team[r["opp"]][r["kind"]].append({"won": False, **r})

    updated = 0
    for tf in sorted(teams_dir.glob("*.json")):
        tid = tf.stem
        doc = json.loads(tf.read_text(encoding="utf-8"))
        tmap = by_team.get(tid, {})
        summary_by_obj = {}
        for kind in ("dragon", "voidgrub", "herald", "baron", "atakhan", "elder"):
            rows = tmap.get(kind, [])
            if not rows:
                continue
            takes = [r for r in rows if r["won"]]
            n_all = len(rows)
            n_takes = len(takes)
            # Pit presence when this team secures vs overall contests
            avg_n60 = sum((r["t_n60"] if r["won"] else r["o_n60"]) for r in rows) / n_all
            avg_n30 = sum((r["t_n30"] if r["won"] else r["o_n30"]) for r in rows) / n_all
            avg_n15 = sum((r["t_n15"] if r["won"] else r["o_n15"]) for r in rows) / n_all
            first_mover = sum(
                1 for r in rows if ((r["t_n30"] > r["o_n30"]) if r["won"] else (r["o_n30"] > r["t_n30"]))
            )
            first_mover_conv_den = max(1, first_mover)
            first_mover_conv_num = sum(1 for r in takes if r["t_n30"] > r["o_n30"])
            deficit_takes = sum(1 for r in takes if r["g_diff_30"] <= -1000)
            contested_takes = sum(1 for r in takes if r["contested"])
            avg_gold_take = (sum(r["g_diff_30"] for r in takes) / n_takes) if n_takes else 0.0

            summary_by_obj[kind] = {
                "contests": n_all,
                "takes": n_takes,
                "secureRate": round(n_takes / n_all, 3),
                "avgPit60s": round(avg_n60, 2),
                "avgPit30s": round(avg_n30, 2),
                "avgPit15s": round(avg_n15, 2),
                "firstArrivalRate30s": round(first_mover / n_all, 3),
                "firstArrivalSecureRate": round(first_mover_conv_num / first_mover_conv_den, 3) if first_mover >= 3 else None,
                "deficitTakeRate": round(deficit_takes / max(1, n_takes), 3),
                "contestedTakeRate": round(contested_takes / max(1, n_takes), 3),
                "avgGoldDiffAtTake30s": int(round(avg_gold_take)),
            }

        doc["objectiveWindows"] = summary_by_obj
        tf.write_text(json.dumps(doc, separators=(",", ":")), encoding="utf-8")
        updated += 1
    print(f"Enriched {updated} ChronoDraft team dossiers with real -60s/-30s/-15s objective setup windows.")


if __name__ == "__main__":
    main()
