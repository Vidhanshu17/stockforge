type ToneKind = "success" | "warning" | "error";

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtor) return null;
  if (!audioCtx) audioCtx = new AudioCtor();
  if (audioCtx.state === "suspended") {
    void audioCtx.resume();
  }
  return audioCtx;
}

function beep(
  ctx: AudioContext,
  freq: number,
  durationMs: number,
  delayMs = 0,
  type: OscillatorType = "sine"
) {
  const start = ctx.currentTime + delayMs / 1000;
  const end = start + durationMs / 1000;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.001, start);
  gain.gain.exponentialRampToValueAtTime(0.14, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, end);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(end + 0.02);
}

export function playScanSound(kind: ToneKind, muted: boolean): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (kind === "success") {
    beep(ctx, 1320, 90, 0, "sine");
  } else if (kind === "warning") {
    beep(ctx, 980, 90, 0, "triangle");
    beep(ctx, 1320, 120, 110, "triangle");
  } else {
    beep(ctx, 240, 200, 0, "sawtooth");
  }
}
