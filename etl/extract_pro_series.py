"""Extract 6 curated 5-game pro Hard Fearless series draft sequences for ChronoDraft Pro Series Audit & Counterfactual Forking.

GRID License Compliance (§4b):
- Reads raw events_*.jsonl.zst strictly from external STL_DATA_DIR.
- Emits ONLY a tiny (~12 KB) curated showcase excerpt of 6 public pro draft sequences
  (team IDs, game winner, patch, and 20-step ban/pick order) reasonably necessary to
  demonstrate ChronoDraft's Pro Series Fearless Audit & Counterfactual Fork feature.
"""

from __future__ import annotations

import csv
import json
import os
from pathlib import Path
from typing import Any, Dict, List

import zstandard as zstd

SHOWCASE_SERIES = [
    "2953533",  # Cloud9 Kia vs FlyQuest (5g)
    "2796222",  # Cloud9 Kia vs FlyQuest (5g)
    "2842357",  # Cloud9 Kia vs Shopify Rebellion (5g)
    "2754370",  # T1 vs Hanwha Life Esports (5g)
    "2754376",  # Gen.G Esports vs Hanwha Life Esports (5g)
    "2765828",  # Karmine Corp vs Fnatic (5g)
]


def load_games_meta(meta_dir: Path) -> Dict[str, List[Dict[str, str]]]:
    by_series: Dict[str, List[Dict[str, str]]] = {}
    with open(meta_dir / "games.csv", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            if row.get("title") != "lol":
                continue
            sid = row["series_id"]
            if sid in SHOWCASE_SERIES:
                by_series.setdefault(sid, []).append(row)
    for sid in by_series:
        by_series[sid].sort(key=lambda r: int(r["game_number"]))
    return by_series


def extract_series_drafts(zst_path: Path, games_meta: List[Dict[str, str]]) -> List[Dict[str, Any]]:
    dctx = zstd.ZstdDecompressor()
    # Collect bans/picks per game in order (split whenever a new game starts or game_number changes)
    game_actions: List[List[Dict[str, str]]] = []
    cur_actions: List[Dict[str, str]] = []
    seen_game_start = False

    with open(zst_path, "rb") as fh:
        with dctx.stream_reader(fh) as reader:
            buf = b""
            while True:
                chunk = reader.read(131072)
                if not chunk:
                    break
                buf += chunk
                lines = buf.split(b"\n")
                buf = lines[-1]
                for line in lines[:-1]:
                    if not line:
                        continue
                    obj = json.loads(line)
                    for ev in obj.get("events", []):
                        etype = ev.get("type", "")
                        if etype in ("series-started-game", "tournament-started-game"):
                            if cur_actions:
                                game_actions.append(cur_actions)
                                cur_actions = []
                            seen_game_start = True
                        elif etype in ("team-banned-character", "team-picked-character"):
                            actor_id = str(ev.get("actor", {}).get("id", ""))
                            champ = ev.get("target", {}).get("state", {}).get("name") or ""
                            if champ:
                                cur_actions.append({
                                    "action": "ban" if "banned" in etype else "pick",
                                    "teamId": actor_id,
                                    "champion": champ,
                                })
                        elif etype in ("team-won-game", "series-ended-game"):
                            if cur_actions:
                                game_actions.append(cur_actions)
                                cur_actions = []
            if cur_actions:
                game_actions.append(cur_actions)

    # Filter out accidental empty/incomplete chunks and align with games_meta
    clean_chunks = [c for c in game_actions if len(c) >= 16]
    out_games: List[Dict[str, Any]] = []
    for idx, gm in enumerate(games_meta):
        if idx >= len(clean_chunks):
            break
        acts = clean_chunks[idx]
        t1_id, t1_name, t1_side = gm["team1_id"], gm["team1_name"], gm["team1_side"].lower()
        t2_id, t2_name, t2_side = gm["team2_id"], gm["team2_name"], gm["team2_side"].lower()
        blue_id = t1_id if t1_side == "blue" else t2_id
        blue_name = t1_name if t1_side == "blue" else t2_name
        red_id = t2_id if t1_side == "blue" else t1_id
        red_name = t2_name if t1_side == "blue" else t1_name
        winner_side = "blue" if gm["winner_team_id"] == blue_id else "red"

        # Normalize to exact 20-step sequence tagged with side
        steps = []
        for a in acts[:20]:
            side = "blue" if a["teamId"] == blue_id else "red"
            steps.append({
                "side": side,
                "action": a["action"],
                "champion": a["champion"],
            })
        if len(steps) == 20:
            out_games.append({
                "gameNumber": int(gm["game_number"]),
                "patch": gm.get("patch", ""),
                "blueTeamId": blue_id,
                "blueTeamName": blue_name,
                "redTeamId": red_id,
                "redTeamName": red_name,
                "winnerSide": winner_side,
                "steps": steps,
            })
    return out_games


def main() -> None:
    data_dir = Path(os.environ.get("STL_DATA_DIR", r"D:\Hackathon-Cloud9-Data\grid-starter"))
    repo_root = Path(__file__).resolve().parent.parent
    index_path = repo_root / "web" / "public" / "data" / "index.json"
    with open(index_path, encoding="utf-8") as f:
        idx = json.load(f)
    known_teams = {t["teamId"] for t in idx["teams"]}

    games_meta = load_games_meta(data_dir / "meta")
    series_list = []

    for sid in SHOWCASE_SERIES:
        gm = games_meta.get(sid, [])
        zst = data_dir / "lol" / f"events_{sid}_grid.jsonl.zst"
        if not gm or not zst.exists():
            continue
        games = extract_series_drafts(zst, gm)
        if len(games) < 4:
            continue
        g1 = games[0]
        if g1["blueTeamId"] not in known_teams or g1["redTeamId"] not in known_teams:
            continue
        # Compute series score for teamA (G1 blue) vs teamB (G1 red)
        tA, tB = g1["blueTeamId"], g1["redTeamId"]
        tA_name, tB_name = g1["blueTeamName"], g1["redTeamName"]
        sA = sum(1 for g in games if (g["blueTeamId"] if g["winnerSide"] == "blue" else g["redTeamId"]) == tA)
        sB = len(games) - sA
        is_c9 = "Cloud9" in tA_name or "Cloud9" in tB_name
        series_list.append({
            "seriesId": sid,
            "label": f"{tA_name} vs {tB_name} ({sA}-{sB})",
            "patch": g1["patch"],
            "isCloud9": is_c9,
            "teamAId": tA,
            "teamAName": tA_name,
            "teamBId": tB,
            "teamBName": tB_name,
            "finalScore": f"{sA}-{sB}",
            "games": games,
        })

    out_path = repo_root / "web" / "public" / "data" / "pro_series.json"
    payload = {
        "source": "Curated 6-series Hard Fearless draft showcase excerpt (GRID Starter Dataset, §4b compliant)",
        "series": series_list,
    }
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, separators=(",", ":"))
    print(f"Wrote {len(series_list)} real 5-game pro series to {out_path} ({out_path.stat().st_size} bytes)")
    for s in series_list:
        print(f"  - {s['seriesId']}: {s['label']} | {len(s['games'])} games | patch {s['patch']}")


if __name__ == "__main__":
    main()
