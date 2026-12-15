// Web Audio chime: two soft bell tones. No audio files to load or cache.
let ctx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  return ctx;
}

/** Call from a user gesture so browsers allow playback later. */
export function unlockAudio() {
  const c = getContext();
  if (c && c.state === "suspended") void c.resume();
}

export function playChime() {
  const c = getContext();
  if (!c) return;
  if (c.state === "suspended") void c.resume();
  const start = c.currentTime + 0.01;
  [
    { freq: 880, at: 0 },
    { freq: 1318.5, at: 0.16 },
  ].forEach(({ freq, at }) => {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, start + at);
    gain.gain.exponentialRampToValueAtTime(0.28, start + at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + at + 0.9);
    osc.connect(gain).connect(c.destination);
    osc.start(start + at);
    osc.stop(start + at + 0.95);
  });
}
