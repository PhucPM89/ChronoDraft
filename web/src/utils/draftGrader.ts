export type MoveGradeSymbol = "!!" | "★" | "✓" | "?!" | "??";

export interface DraftMoveAnnotation {
  stepIdx: number;
  code: string;
  side: "blue" | "red";
  action: "ban" | "pick";
  champion: string;
  bestChampion: string;
  evDeltaPct: number; // Relative to solver's best move (0 = optimal, negative = suboptimal)
  bo5BlueProbAfter: number; // 0..1
  symbol: MoveGradeSymbol;
  label: "BRILLIANT" | "BEST" | "GOOD" | "INACCURACY" | "BLUNDER";
}

/**
 * STOCKFISH / CHESS.COM-STYLE HARD FEARLESS DRAFT MOVE GRADER (ChronoDraft v13)
 *
 * Grades every single ban & pick in real time against the Bo5 Hard Fearless Markov Solver:
 *  - `!! BRILLIANT`: Poison-Pill / Starvation play beating naive EV or top-1 high-impact pinch
 *  - `★ BEST`: Matches solver #1 or within 0.25% Bo5 EV
 *  - `✓ GOOD`: Within 0.85% Bo5 EV
 *  - `?! INACCURACY`: Loses 0.85%–1.8% Bo5 Series EV
 *  - `?? BLUNDER`: Drops >1.8% Bo5 Series EV
 */
export function gradeDraftMove(params: {
  stepIdx: number;
  code: string;
  side: "blue" | "red";
  action: "ban" | "pick";
  chosenChampion: string;
  chosenBo5DeltaPct: number;
  bestChampion: string;
  bestBo5DeltaPct: number;
  isPoisonPill: boolean;
  bo5BlueProbAfter: number;
}): DraftMoveAnnotation {
  const diff = Number((params.chosenBo5DeltaPct - params.bestBo5DeltaPct).toFixed(2));
  let symbol: MoveGradeSymbol = "✓";
  let label: DraftMoveAnnotation["label"] = "GOOD";

  if (params.isPoisonPill && diff >= -0.35) {
    symbol = "!!";
    label = "BRILLIANT";
  } else if (params.chosenChampion === params.bestChampion || diff >= -0.25) {
    symbol = "★";
    label = "BEST";
  } else if (diff >= -0.85) {
    symbol = "✓";
    label = "GOOD";
  } else if (diff >= -1.8) {
    symbol = "?!";
    label = "INACCURACY";
  } else {
    symbol = "??";
    label = "BLUNDER";
  }

  return {
    stepIdx: params.stepIdx,
    code: params.code,
    side: params.side,
    action: params.action,
    champion: params.chosenChampion,
    bestChampion: params.bestChampion,
    evDeltaPct: diff,
    bo5BlueProbAfter: params.bo5BlueProbAfter,
    symbol,
    label,
  };
}
