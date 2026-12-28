import React, { useEffect, useState } from "react";
import type { RoleKey } from "../types";
import { getChampionLoadingUrl, getChampionPortraitUrl } from "../utils/ddragon";

export function BroadcastSlotCard({
  role,
  playerName,
  champion,
  side,
  isActiveTurn,
}: {
  role: RoleKey;
  playerName: string;
  champion?: string;
  side: "blue" | "red";
  isActiveTurn: boolean;
}) {
  const [imgErr, setImgErr] = useState(false);
  useEffect(() => setImgErr(false), [champion]);

  const accentBorder =
    side === "blue"
      ? isActiveTurn
        ? "border-[#3B82F6] shadow-[0_0_24px_rgba(59,130,246,0.35)]"
        : "border-white/10"
      : isActiveTurn
      ? "border-[#E11D48] shadow-[0_0_24px_rgba(225,29,72,0.35)]"
      : "border-white/10";

  return (
    <div
      className={`relative h-[176px] rounded-[6px] overflow-hidden border bg-[#11141D] transition-all duration-300 ${accentBorder}`}
    >
      {champion && !imgErr ? (
        <img
          src={getChampionLoadingUrl(champion)}
          alt={champion}
          onError={() => setImgErr(true)}
          className="absolute inset-0 w-full h-full object-cover object-top scale-[1.04]"
        />
      ) : (
        <div
          className={`absolute inset-0 ${
            side === "blue"
              ? "bg-gradient-to-b from-[#131A29] to-[#0B0E16]"
              : "bg-gradient-to-b from-[#23121A] to-[#0B0E16]"
          }`}
        />
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-[#07090E] via-[#07090E]/35 to-transparent" />

      <div className="absolute top-2 left-2 right-2 flex items-center justify-between">
        <span className="text-[10px] font-mono font-bold tracking-wider px-1.5 py-0.5 rounded bg-black/65 text-white/80 backdrop-blur-sm">
          {role}
        </span>
        {isActiveTurn && (
          <span
            className={`w-2 h-2 rounded-full animate-pulse ${
              side === "blue" ? "bg-[#60A5FA]" : "bg-[#FB7185]"
            }`}
          />
        )}
      </div>

      <div className="absolute bottom-0 left-0 right-0 p-2.5">
        <div className="font-display text-lg font-extrabold tracking-wide uppercase leading-none text-white truncate drop-shadow">
          {champion || "OPEN"}
        </div>
        <div
          className={`text-[11px] font-medium truncate mt-0.5 ${
            side === "blue" ? "text-[#93C5FD]" : "text-[#FDA4AF]"
          }`}
        >
          {playerName}
        </div>
      </div>
    </div>
  );
}

export function SmallBanIcon({ name }: { name?: string }) {
  return (
    <div className="relative w-8 h-8 rounded-[4px] overflow-hidden bg-white/[0.04] border border-white/10">
      {name && (
        <>
          <img
            src={getChampionPortraitUrl(name)}
            alt={name}
            className="w-full h-full object-cover grayscale opacity-55 scale-110"
          />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-[140%] h-[1.5px] bg-[#E11D48] -rotate-45" />
          </div>
        </>
      )}
    </div>
  );
}
