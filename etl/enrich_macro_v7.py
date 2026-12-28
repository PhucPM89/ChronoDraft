"""Enrich ChronoDraft team summaries with real GRID Vision Economy, 3:30 Scuttler Control,
Early Turret Plates, Patch 16.x Recency Split, and Cross-Game Fearless Ban Cliffs.

GRID License Compliance:
- Reads raw GRID starter files strictly from external STL_DATA_DIR.
- Writes ONLY aggregated team-level statistical summaries into web/public/data/teams/*.json.
"""

from __future__ import annotations

import csv
import json
import os
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from typing import Any, Dict, List, Set, Tuple

import zstandard as zstd

NEEDLES = (
    b"started-game",
    b"-character",
    b"Control Ward",
    b"Oracle Lens",
    b"Farsight Alteration",
    b"slayRiftScuttler",
    b"destroyTurretPlate",
)


def process_one_series(args: Tuple[str, List[Dict[str, str]], Set[str]]) -> Dict[str, Any]:
    zst_str, gms, target_ids = args
    dctx = zstd.ZstdDecompressor()
    cw = defaultdict(int)
    oracle = defaultdict(int)
    farsight = defaultdict(int)
    crab_top = defaultdict(int)
    crab_bot = defaultdict(int)
    plate_top = defaultdict(int)
    plate_mid = defaultdict(int)
    plate_bot = defaultdict(int)

    per_game_picks: List[Dict[str, Set[str]]] = []
    per_game_bans: List[Set[str]] = []
    cur_picks: Dict[str, Set[str]] = defaultdict(set)
    cur_bans: Set[str] = set()
    seen_draft = 0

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
                    if not any(n in line for n in NEEDLES):
                        continue
                    try:
                        obj = json.loads(line)
                    except Exception:
                        continue
                    for ev in obj.get("events", []):
                        etype = ev.get("type", "")
                        if etype in ("series-started-game", "tournament-started-game"):
                            if seen_draft >= 10:
                                per_game_picks.append(cur_picks)
                                per_game_bans.append(cur_bans)
                                cur_picks = defaultdict(set)
                                cur_bans = set()
                                seen_draft = 0
                        elif etype == "team-picked-character":
                            tid = str(ev.get("actor", {}).get("id", ""))
                            champ = ev.get("target", {}).get("state", {}).get("name") or ""
                            if champ:
                                cur_picks[tid].add(champ)
                                seen_draft += 1
                        elif etype == "team-banned-character":
                            champ = ev.get("target", {}).get("state", {}).get("name") or ""
                            if champ:
                                cur_bans.add(champ)
                                seen_draft += 1
                        elif etype == "player-purchased-item":
                            tid = str(ev.get("actor", {}).get("state", {}).get("teamId", ""))
                            if tid in target_ids:
                                item = ev.get("target", {}).get("state", {}).get("name") or ""
                                if item == "Control Ward":
                                    cw[tid] += 1
                                elif item == "Oracle Lens":
                                    oracle[tid] += 1
                                elif item == "Farsight Alteration":
                                    farsight[tid] += 1
                        elif etype == "player-completed-slayRiftScuttlerTop":
                            tid = str(ev.get("actor", {}).get("state", {}).get("teamId", ""))
                            if tid in target_ids:
                                crab_top[tid] += 1
                        elif etype == "player-completed-slayRiftScuttlerBot":
                            tid = str(ev.get("actor", {}).get("state", {}).get("teamId", ""))
                            if tid in target_ids:
                                crab_bot[tid] += 1
                        elif etype == "player-completed-destroyTurretPlateTop":
                            tid = str(ev.get("actor", {}).get("state", {}).get("teamId", ""))
                            if tid in target_ids:
                                plate_top[tid] += 1
                        elif etype == "player-completed-destroyTurretPlateMid":
                            tid = str(ev.get("actor", {}).get("state", {}).get("teamId", ""))
                            if tid in target_ids:
                                plate_mid[tid] += 1
                        elif etype == "player-completed-destroyTurretPlateBot":
                            tid = str(ev.get("actor", {}).get("state", {}).get("teamId", ""))
                            if tid in target_ids:
                                plate_bot[tid] += 1
            if seen_draft >= 10:
                per_game_picks.append(cur_picks)
                per_game_bans.append(cur_bans)

    return {
        "gms": gms,
        "cw": dict(cw),
        "oracle": dict(oracle),
        "farsight": dict(farsight),
        "crab_top": dict(crab_top),
        "crab_bot": dict(crab_bot),
        "plate_top": dict(plate_top),
        "plate_mid": dict(plate_mid),
        "plate_bot": dict(plate_bot),
        "per_game_picks": [{k: list(v) for k, v in d.items()} for d in per_game_picks],
        "per_game_bans": [list(s) for s in per_game_bans],
    }


def load_lol_games(meta_dir: Path) -> Dict[str, List[Dict[str, str]]]:
    by_series: Dict[str, List[Dict[str, str]]] = defaultdict(list)
    with open(meta_dir / "games.csv", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            if row.get("title") != "lol":
                continue
            by_series[row["series_id"]].append(row)
    for sid in by_series:
        by_series[sid].sort(key=lambda r: int(r["game_number"]))
    return by_series


def main() -> None:
    data_dir = Path(os.environ.get("STL_DATA_DIR", r"D:\Hackathon-Cloud9-Data\grid-starter"))
    out_teams_dir = Path(__file__).resolve().parent.parent / "web" / "public" / "data" / "teams"
    target_ids: Set[str] = {p.stem for p in out_teams_dir.glob("*.json")}
    by_series = load_lol_games(data_dir / "meta")
    lol_dir = data_dir / "lol"

    jobs: List[Tuple[str, List[Dict[str, str]], Set[str]]] = []
    for sid, gms in by_series.items():
        involved = {gm["team1_id"] for gm in gms} | {gm["team2_id"] for gm in gms}
        if not (involved & target_ids):
            continue
        zst_path = lol_dir / f"events_{sid}_grid.jsonl.zst"
        if zst_path.exists():
            jobs.append((str(zst_path), gms, target_ids))

    games_seen = defaultdict(int)
    cw_count = defaultdict(int)
    oracle_count = defaultdict(int)
    farsight_count = defaultdict(int)
    crab_top = defaultdict(int)
    crab_bot = defaultdict(int)
    plate_top = defaultdict(int)
    plate_mid = defaultdict(int)
    plate_bot = defaultdict(int)
    recent_games = defaultdict(int)
    recent_wins = defaultdict(int)
    recent_champ_games: Dict[str, Dict[str, int]] = defaultdict(lambda: defaultdict(int))
    recent_champ_wins: Dict[str, Dict[str, int]] = defaultdict(lambda: defaultdict(int))
    champ_with_g: Dict[str, Dict[str, int]] = defaultdict(lambda: defaultdict(int))
    champ_with_w: Dict[str, Dict[str, int]] = defaultdict(lambda: defaultdict(int))
    champ_denied_g25_g: Dict[str, Dict[str, int]] = defaultdict(lambda: defaultdict(int))
    champ_denied_g25_w: Dict[str, Dict[str, int]] = defaultdict(lambda: defaultdict(int))

    workers = min(8, os.cpu_count() or 4)
    with ProcessPoolExecutor(max_workers=workers) as ex:
        for res in ex.map(process_one_series, jobs, chunksize=8):
            for k, v in res["cw"].items(): cw_count[k] += v
            for k, v in res["oracle"].items(): oracle_count[k] += v
            for k, v in res["farsight"].items(): farsight_count[k] += v
            for k, v in res["crab_top"].items(): crab_top[k] += v
            for k, v in res["crab_bot"].items(): crab_bot[k] += v
            for k, v in res["plate_top"].items(): plate_top[k] += v
            for k, v in res["plate_mid"].items(): plate_mid[k] += v
            for k, v in res["plate_bot"].items(): plate_bot[k] += v

            gms = res["gms"]
            per_game_picks = res["per_game_picks"]
            per_game_bans = res["per_game_bans"]
            burned_so_far: Set[str] = set()
            for idx, gm in enumerate(gms):
                for tid in (gm["team1_id"], gm["team2_id"]):
                    if tid in target_ids:
                        games_seen[tid] += 1
                        if str(gm.get("patch", "")).startswith("16."):
                            recent_games[tid] += 1
                            if gm["winner_team_id"] == tid:
                                recent_wins[tid] += 1
                if idx >= len(per_game_picks):
                    continue
                gnum = int(gm["game_number"])
                is_recent = str(gm.get("patch", "")).startswith("16.")
                picks_map = {k: set(v) for k, v in per_game_picks[idx].items()}
                denied_this_game = burned_so_far | set(per_game_bans[idx])
                for tid in (gm["team1_id"], gm["team2_id"]):
                    if tid not in target_ids:
                        continue
                    won = 1 if gm["winner_team_id"] == tid else 0
                    t_picks = picks_map.get(tid, set())
                    for c in t_picks:
                        champ_with_g[tid][c] += 1
                        champ_with_w[tid][c] += won
                        if is_recent:
                            recent_champ_games[tid][c] += 1
                            recent_champ_wins[tid][c] += won
                    if gnum >= 2:
                        for c in denied_this_game:
                            if c not in t_picks:
                                champ_denied_g25_g[tid][c] += 1
                                champ_denied_g25_w[tid][c] += won
                for s in picks_map.values():
                    burned_so_far |= s

    updated = 0
    for p in sorted(out_teams_dir.glob("*.json")):
        tid = p.stem
        doc = json.loads(p.read_text(encoding="utf-8"))
        g = max(1, games_seen.get(tid, doc.get("games", 1)))
        crabs = crab_top[tid] + crab_bot[tid]
        doc.setdefault("macro", {})
        doc["macro"]["vision"] = {
            "controlWardsPerGame": round(cw_count[tid] / g, 1),
            "oracleLensPerGame": round(oracle_count[tid] / g, 2),
            "farsightPerGame": round(farsight_count[tid] / g, 2),
        }
        doc["macro"]["scuttler"] = {
            "topShare": round(crab_top[tid] / crabs, 3) if crabs > 0 else 0.5,
            "botShare": round(crab_bot[tid] / crabs, 3) if crabs > 0 else 0.5,
            "avgPerGame": round(crabs / g, 2),
            "totalCrabs": crabs,
        }
        doc["macro"]["plates"] = {
            "topPerGame": round(plate_top[tid] / g, 2),
            "midPerGame": round(plate_mid[tid] / g, 2),
            "botPerGame": round(plate_bot[tid] / g, 2),
            "totalPerGame": round((plate_top[tid] + plate_mid[tid] + plate_bot[tid]) / g, 2),
        }
        rg = recent_games[tid]
        top_recent = sorted(
            [
                {
                    "champion": c,
                    "games": cnt,
                    "wins": recent_champ_wins[tid][c],
                    "winRate": round(recent_champ_wins[tid][c] / cnt, 3),
                }
                for c, cnt in recent_champ_games[tid].items()
                if cnt >= 2
            ],
            key=lambda x: (-x["games"], -x["winRate"]),
        )[:8]
        doc["patchSummary"] = {
            "recentLabel": "Patch 16.x",
            "recentGames": rg,
            "recentWinRate": round(recent_wins[tid] / rg, 4) if rg > 0 else doc.get("winRate", 0.5),
            "recentTopChamps": top_recent,
        }
        cliffs: List[Dict[str, Any]] = []
        for champ, wg in champ_with_g[tid].items():
            dg = champ_denied_g25_g[tid].get(champ, 0)
            if wg >= 5 and dg >= 5:
                wr_with = champ_with_w[tid][champ] / wg
                wr_denied = champ_denied_g25_w[tid][champ] / dg
                drop = wr_with - wr_denied
                if drop >= 0.04:
                    cliffs.append({
                        "champion": champ,
                        "gamesWith": wg,
                        "winRateWith": round(wr_with, 3),
                        "gamesDeniedG25": dg,
                        "winRateDeniedG25": round(wr_denied, 3),
                        "wrDropPct": round(drop * 100, 1),
                    })
        cliffs.sort(key=lambda x: (-x["wrDropPct"], -x["gamesWith"]))
        doc["banCliffs"] = cliffs[:8]
        p.write_text(json.dumps(doc, ensure_ascii=False, indent=2), encoding="utf-8")
        updated += 1

    print(f"ENRICH_MACRO_V7_OK jobs={len(jobs)} teams_updated={updated}")


if __name__ == "__main__":
    main()
