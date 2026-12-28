import React from "react";
import { getChampionPortraitUrl } from "../utils/ddragon";

interface DepletionPoint {
  game: number;
  burnedCount: number;
  blueComfortTotal: number;
  redComfortTotal: number;
}

interface RolePoolHealth {
  role: string;
  playerName: string;
  remainingSChamps: number;
  starvationRisk: string;
  topRemaining: Array<{ champion: string; games: number }>;
}

interface Props {
  depletionCurve: DepletionPoint[];
  gameNumber: number;
  redTeamName: string;
  redPoolHealth: RolePoolHealth[];
}

export const PoolCliffPanel: React.FC<Props> = ({
  depletionCurve,
  gameNumber,
  redTeamName,
  redPoolHealth,
}) => (
  <div className="space-y-5">
    <div>
      <div className="flex items-center justify-between text-xs font-mono text-white/60 mb-3">
        <span>COMFORT POOL REMAINING (G1 → G5)</span>
        <span className="text-[#C8AA6E]">UP TO 40 BURNED</span>
      </div>
      <div className="grid grid-cols-5 gap-3">
        {depletionCurve.map((pt) => {
          const maxP = Math.max(
            1,
            depletionCurve[0]?.blueComfortTotal ?? 40,
            depletionCurve[0]?.redComfortTotal ?? 40
          );
          const bH = Math.max(12, Math.round((pt.blueComfortTotal / maxP) * 76));
          const rH = Math.max(12, Math.round((pt.redComfortTotal / maxP) * 76));
          return (
            <div
              key={pt.game}
              className={`p-2.5 rounded ${
                pt.game === gameNumber
                  ? "bg-white/[0.07] border-t-2 border-[#C8AA6E]"
                  : "bg-white/[0.02]"
              }`}
            >
              <div className="flex justify-between text-[10.5px] font-mono mb-2">
                <span className="text-white font-bold">G{pt.game}</span>
                <span className="text-white/40">{pt.burnedCount}B</span>
              </div>
              <div className="h-[80px] flex items-end justify-center gap-2">
                <div className="flex flex-col items-center gap-1">
                  <span className="text-[10px] font-mono text-[#93C5FD]">{pt.blueComfortTotal}</span>
                  <div style={{ height: bH }} className="w-4 rounded-t-[2px] bg-[#3B82F6]" />
                </div>
                <div className="flex flex-col items-center gap-1">
                  <span className="text-[10px] font-mono text-[#FDA4AF]">{pt.redComfortTotal}</span>
                  <div style={{ height: rH }} className="w-4 rounded-t-[2px] bg-[#E11D48]" />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>

    <div className="space-y-2.5">
      <div className="text-xs font-mono text-[#FB7185] uppercase">
        {redTeamName} Remaining Comfort Champions
      </div>
      {redPoolHealth.map((h) => (
        <div
          key={h.role}
          className="flex items-center justify-between py-2 border-b border-white/[0.07]"
        >
          <div>
            <div className="text-xs font-semibold text-white">
              <span className="font-mono text-white/45 mr-2">{h.role}</span>
              {h.playerName}
            </div>
            <div className="text-[10.5px] font-mono text-white/45 mt-0.5">
              {h.remainingSChamps} comfort picks left · {h.starvationRisk}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {h.topRemaining.slice(0, 4).map((t) => (
              <div key={t.champion} className="relative" title={`${t.champion} (${t.games}g)`}>
                <img
                  src={getChampionPortraitUrl(t.champion)}
                  alt={t.champion}
                  className="w-8 h-8 rounded-[3px] object-cover border border-white/15"
                />
                <span className="absolute -bottom-1 -right-1 text-[8.5px] font-mono font-bold px-1 rounded bg-black/90 text-white">
                  {t.games}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  </div>
);
