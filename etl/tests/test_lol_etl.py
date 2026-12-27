"""Shift-Left unit tests for ChronoDraft LoL GRID ETL & Walk-Forward calibration math."""

from __future__ import annotations

from etl.extract_lol import canonicalize_game_rosters, compute_pool_cliff_score, shannon_entropy, wilson_ci


def test_wilson_ci_bounds_and_narrowing():
    lo, hi = wilson_ci(60, 100)
    assert 0.49 < lo < 0.60 < hi < 0.70
    lo2, hi2 = wilson_ci(600, 1000)
    assert (hi2 - lo2) < (hi - lo)
    assert wilson_ci(0, 0) == (0.0, 0.0)


def test_pool_cliff_starvation_detects_narrow_player_pools():
    # Two-trick player (90% of games on top 2 champions) -> high Fearless starvation cliff!
    narrow = {"K'Sante": (18, 12), "Rumble": (18, 11), "Gnar": (2, 1), "Jayce": (2, 0)}
    # Ocean-pool player spread evenly across 8 champions -> low cliff!
    ocean = {f"C{i}": (5, 3) for i in range(8)}
    assert compute_pool_cliff_score(narrow, 2) > 0.85
    assert compute_pool_cliff_score(ocean, 2) <= 0.26
    assert shannon_entropy([5, 5, 5, 5]) > shannon_entropy([18, 1, 1, 0])


def test_canonicalize_game_rosters_reorders_shuffled_slots():
    # Deliberately scrambled roster order (SUP, BOT, JGL, TOP, MID)
    games = {
        "g1": {
            "rosters": [
                (
                    "47351",
                    "blue",
                    [
                        ("24843", "Vulcan", "Alistar"),
                        ("27211", "Zven", "Ezreal"),
                        ("24165", "Blaber", "Vi"),
                        ("22956", "Thanatos", "Renekton"),
                        ("21565", "Loki", "Azir"),
                    ],
                )
            ]
        }
    }
    canonicalize_game_rosters(games)
    ordered = [p[1] for p in games["g1"]["rosters"][0][2]]
    assert ordered == ["Thanatos", "Blaber", "Loki", "Zven", "Vulcan"]
