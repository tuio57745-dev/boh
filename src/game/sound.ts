let audioCtx: AudioContext | null = null;
let muted = false;

function ctx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtor) audioCtx = new AudioCtor();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function setMuted(v: boolean): void {
  muted = v;
}

export function isMuted(): boolean {
  return muted;
}

export function playTone(
  freq: number,
  duration = 0.12,
  type: OscillatorType = 'triangle',
  volume = 0.08,
  slideTo?: number
): void {
  const c = ctx();
  if (!c) return;
  const now = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export const sfx = {
  jump: () => playTone(260, 0.14, 'sine', 0.08, 490),
  bounce: () => playTone(220, 0.22, 'triangle', 0.11, 740),
  coin: () => {
    playTone(880, 0.09, 'sine', 0.08);
    setTimeout(() => playTone(1318, 0.15, 'sine', 0.07), 55);
  },
  hit: () => playTone(620, 0.1, 'triangle', 0.09, 980),
  beep: (high = false) => playTone(high ? 880 : 440, high ? 0.24 : 0.11, 'square', 0.045),
  win: () => {
    playTone(523, 0.12, 'triangle', 0.09);
    setTimeout(() => playTone(659, 0.12, 'triangle', 0.09), 90);
    setTimeout(() => playTone(784, 0.14, 'triangle', 0.09), 180);
    setTimeout(() => playTone(1046, 0.3, 'triangle', 0.1), 280);
  },
  fall: () => playTone(320, 0.32, 'sawtooth', 0.05, 95),
  tag: () => playTone(520, 0.16, 'sawtooth', 0.06, 200),
  emote: () => playTone(587, 0.12, 'sine', 0.06, 784),
  click: () => playTone(480, 0.05, 'sine', 0.05),
};
