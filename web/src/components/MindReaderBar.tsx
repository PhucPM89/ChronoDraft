import React from "react";
import { Eye, Crosshair } from "lucide-react";
import { getChampionPortraitUrl } from "../utils/ddragon";

export interface MindReadPrediction {
  champion: string;
  role: string;
  probPct: number;
  action: "ban" | "pick";
}

interface Props {
  enemyName: string;
  predictions: MindReadPrediction[];
  canSnipe: boolean;
  onSnipe: (champion: string) => void;
}

/**
 * LIVE "ENEMY COACH MIND-READER" NEXT-MOVE SNIPE RADAR (ChronoDraft v9)
 * Exposes the opponent's top 3 statistically predicted next moves (54.24% Top-5 validated GRID model)
 * with 1-click SNIPE/DENY buttons!
 */
export const MindReaderBar: React.FC<Props> = ({ enemyName, predictions, canSnipe, onSnipe }) => {
  if (predictions.length === 0) return null;

  return (
    <div className="mb-3 px-3 py-2 rounded bg-[#E11D48]/10 border border-[#E11D48]/30 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2 text-[10.5px] font-mono">
        <Eye className="w-3.5 h-3.5 text-[#FB7185] shrink-0" />
        <span className="text-[#FDA4AF] font-bold uppercase tracking-wider">
          {enemyName} Mind-Reader:
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {predictions.map((p) => (
          <button
            key={p.champion}
            disabled={!canSnipe}
            onClick={() => onSnipe(p.champion)}
            title={`Click to SNIPE/DENY ${p.champion} before ${enemyName} takes it!`}
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-black/55 hover:bg-[#E11D48]/25 border border-white/15 hover:border-[#FB7185] transition disabled:opacity-50"
          >
            <img
              src={getChampionPortraitUrl(p.champion)}
              alt={p.champion}
              className="w-4 h-4 rounded-[2px] object-cover"
            />
            <span className="text-[10.5px] font-mono font-bold text-white">{p.champion}</span>
            <span className="text-[9.5px] font-mono text-[#FB7185]">{p.probPct}%</span>
            {canSnipe && <Crosshair className="w-3 h-3 text-[#C8AA6E]" />}
          </button>
        ))}
      </div>
    </div>
  );
};
