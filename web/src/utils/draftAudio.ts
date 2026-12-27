/**
 * 100% Procedural Worlds Stage Draft WebAudio SFX Synth (ChronoDraft v13)
 * Zero external MP3s: deep Riot-style Champion Lock-In bass slam, Ban shatter, and Brilliant chime!
 */
class WorldsDraftAudio {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensure(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  public playLockIn(action: "ban" | "pick", isBrilliant = false): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = action === "ban" ? "sawtooth" : "triangle";
    osc.frequency.setValueAtTime(action === "ban" ? 150 : 120, now);
    osc.frequency.exponentialRampToValueAtTime(action === "ban" ? 42 : 48, now + 0.28);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);

    if (isBrilliant || action === "pick") {
      const ch = ctx.createOscillator();
      const cg = ctx.createGain();
      ch.type = "sine";
      ch.frequency.setValueAtTime(isBrilliant ? 880 : 523.25, now + 0.03);
      ch.frequency.exponentialRampToValueAtTime(isBrilliant ? 1320 : 659.25, now + 0.25);
      cg.gain.setValueAtTime(isBrilliant ? 0.12 : 0.07, now + 0.03);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      ch.connect(cg).connect(ctx.destination);
      ch.start(now + 0.03);
      ch.stop(now + 0.34);
    }
  }
}

export const draftAudio = new WorldsDraftAudio();
