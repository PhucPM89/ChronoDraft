import React, { useRef } from "react";
import { Download, Upload, FileText } from "lucide-react";
import { parsePrepBinder, serializePrepBinder, type Bo5PrepBinderPayload } from "../utils/prepBinder";

interface Props {
  blueTeamId: string;
  redTeamId: string;
  blueName: string;
  redName: string;
  gameNumber: number;
  burnedChamps: string[];
  blueBans: string[];
  redBans: string[];
  bluePicks: string[];
  redPicks: string[];
  coachNotes: string;
  onChangeNotes: (notes: string) => void;
  onImportBinder: (payload: Bo5PrepBinderPayload) => void;
}

export const PrepBinderBar: React.FC<Props> = ({
  blueTeamId,
  redTeamId,
  blueName,
  redName,
  gameNumber,
  burnedChamps,
  blueBans,
  redBans,
  bluePicks,
  redPicks,
  coachNotes,
  onChangeNotes,
  onImportBinder,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleExport = () => {
    const json = serializePrepBinder({
      blueTeamId,
      redTeamId,
      gameNumber,
      burnedChamps,
      blueBans,
      redBans,
      bluePicks,
      redPicks,
      coachNotes,
    });
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ChronoDraft_${blueName}_vs_${redName}_G${gameNumber}_PrepBinder.json`.replace(/\s+/g, "_");
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const parsed = parsePrepBinder(await f.text());
    if (parsed) onImportBinder(parsed);
    e.target.value = "";
  };

  return (
    <div className="rounded border border-[#222733] bg-[#0B0E14] p-2 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-[#C8AA6E]">
          <FileText className="w-3.5 h-3.5" />
          Bo5 Prep Binder (Zero Spreadsheet)
        </span>
        <div className="flex items-center gap-1.5">
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#C8AA6E]/15 hover:bg-[#C8AA6E]/25 border border-[#C8AA6E]/40 text-[#FDE68A] text-[9.5px] font-mono font-bold"
            title="Export Bo5 Fearless Draft & Coach Notes (.json)"
          >
            <Download className="w-3 h-3" /> Save .JSON
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/[0.05] hover:bg-white/10 border border-white/15 text-white/80 text-[9.5px] font-mono font-bold"
            title="Import saved Bo5 Prep Binder (.json)"
          >
            <Upload className="w-3 h-3" /> Load
          </button>
          <input ref={fileRef} type="file" accept=".json,application/json" onChange={handleFile} className="hidden" />
        </div>
      </div>
      <input
        type="text"
        value={coachNotes}
        onChange={(e) => onChangeNotes(e.target.value)}
        placeholder={`Stage notes for ${blueName} vs ${redName} Game ${gameNumber} (auto-saved locally)...`}
        className="w-full px-2 py-1 rounded bg-black/40 border border-white/10 text-[10.5px] font-mono text-white/90 placeholder:text-white/35 focus:outline-none focus:border-[#C8AA6E]/60"
      />
    </div>
  );
};
