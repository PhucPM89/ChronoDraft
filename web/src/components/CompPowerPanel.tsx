import React from "react";
import { Activity } from "lucide-react";
import type { CompPhysicsReport } from "../utils/compPhysics";

interface Props {
  report: CompPhysicsReport;
  blueName: string;
  redName: string;
}

export const CompPowerPanel: React.FC<Props> = ({ report, blueName, redName }) => {
  const pts = report.curve;
  const toX = (i: number) => 24 + (i / Math.max(1, pts.length - 1)) * 392;
  const toY = (v: number) => 86 - ((Math.max(20, Math.min(98, v)) - 20) / 78) * 68;

  const blueLine = pts.map((p, i) => `${toX(i)},${toY(p.bluePower)}`).join(" ");
  const redLine = pts.map((p, i) => `${toX(i)},${toY(p.redPower)}`).join(" ");

  return (
    <div className="mb-3 pb-3 border-b border-white/10 space-y-2">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-[10.5px] font-mono font-bold uppercase tracking-wider text-white/80">
          <Activity className="w-3.5 h-3.5 text-[#C8AA6E]" />
          Live 0→35m Comp Power-Spike Curve
        </span>
        <span className="text-[10px] font-mono text-white/50">
          <span className="text-[#60A5FA]">― {blueName}</span> ·{" "}
          <span className="text-[#FB7185]">― {redName}</span>
        </span>
      </div>

      <svg
        viewBox="0 0 440 100"
        className="w-full h-[96px] bg-white/[0.02] rounded border border-white/10"
      >
        <line x1="24" y1="52" x2="416" y2="52" stroke="rgba(255,255,255,0.1)" strokeDasharray="3 3" />
        <polyline fill="none" stroke="#3B82F6" strokeWidth="2.4" points={blueLine} />
        <polyline fill="none" stroke="#E11D48" strokeWidth="2.4" points={redLine} />
        {pts.map((p, i) => {
          const x = toX(i);
          return (
            <g key={p.minute}>
              <circle cx={x} cy={toY(p.bluePower)} r="3" fill="#60A5FA" />
              <circle cx={x} cy={toY(p.redPower)} r="3" fill="#FB7185" />
              <text
                x={x}
                y="96"
                fill="rgba(255,255,255,0.45)"
                fontSize="8"
                fontFamily="monospace"
                textAnchor="middle"
              >
                {p.label}
              </text>
            </g>
          );
        })}
      </svg>

      {/* 5-Axis Identity Strip */}
      <div className="grid grid-cols-5 gap-1 text-center font-mono text-[9.5px]">
        {(
          [
            ["ENGAGE", report.blueAxes.engage, report.redAxes.engage],
            ["SKIRMISH", report.blueAxes.skirmish, report.redAxes.skirmish],
            ["SCALING", report.blueAxes.scaling, report.redAxes.scaling],
            ["PICK", report.blueAxes.pick, report.redAxes.pick],
            ["FLEX", report.blueAxes.flexDeception, report.redAxes.flexDeception],
          ] as const
        ).map(([lbl, bv, rv]) => (
          <div key={lbl} className="py-1 rounded bg-white/[0.03] border border-white/[0.06]">
            <div className="text-[8.5px] text-white/45">{lbl}</div>
            <div className="font-bold">
              <span className="text-[#60A5FA]">{bv}</span>
              <span className="text-white/25 mx-0.5">/</span>
              <span className="text-[#FB7185]">{rv}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="text-[10.5px] font-mono text-[#FDE68A] leading-snug">
        {report.peakWindowText}
      </div>
    </div>
  );
};
