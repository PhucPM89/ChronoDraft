import React from "react";
import type { WalkforwardLoLReport } from "../types";

interface Props {
  wf: WalkforwardLoLReport;
}

export const WalkforwardProofPanel: React.FC<Props> = ({ wf }) => (
  <div className="space-y-4">
    <p className="text-xs text-white/65 leading-relaxed">
      Strict chronological 70/30 expanding walk-forward evaluation across{" "}
      <strong className="text-white">{wf.unseenFutureGames} unseen future GRID games</strong>{" "}
      (trained strictly on games &lt; t, zero future leakage).
    </p>
    <div className="grid grid-cols-2 gap-4 py-3 border-y border-white/10">
      <div>
        <div className="text-[10.5px] font-mono text-white/45">NEXT-PICK TOP-5</div>
        <div className="font-display text-4xl font-black text-white">
          {(wf.pickTop5Accuracy * 100).toFixed(1)}%
        </div>
        <div className="text-[11px] font-mono text-white/40">
          vs {(wf.pickBaselineTop5Accuracy * 100).toFixed(1)}% role prior
        </div>
      </div>
      <div>
        <div className="text-[10.5px] font-mono text-white/45">TARGET-BAN TOP-5</div>
        <div className="font-display text-4xl font-black text-[#C8AA6E]">
          {(wf.banTop5Accuracy * 100).toFixed(1)}%
        </div>
        <div className="text-[11px] font-mono text-white/40">
          vs {(wf.banBaselineTop5Accuracy * 100).toFixed(1)}% legal-mask (+
          {((wf.banTop5Accuracy - wf.banBaselineTop5Accuracy) * 100).toFixed(1)} pp)
        </div>
      </div>
    </div>
    <div className="flex items-center justify-between text-xs font-mono text-white/75">
      <span>
        Draft Win Brier: {wf.draftWinBrier} vs {wf.naiveSidePriorBrier}
      </span>
      <span className="text-[#C8AA6E] font-bold">
        +{wf.brierSkillScorePct}% BSS · {(wf.expectedCalibrationError * 100).toFixed(1)}% ECE
      </span>
    </div>
    <div className="text-xs text-white/55 pt-2 border-t border-white/10 leading-relaxed">
      Includes runnable JetBrains MCP Server (<code className="text-white/80">mcp-server/server.mjs</code>),{" "}
      <code className="text-white/80">qodana.yaml</code>, 2-Pass EM Role Canonicalizer, Vision/Scuttler/Plates
      Macro ETL, and Zero-GRID-Leak CI.
    </div>
  </div>
);
