import "pico8-music";
import type { Pico8AudioSource } from "pico8-music";
import { music, sfx } from "../../tunes.js";

export const enum Sound {
  Beep = 19,
  Stretching = 20,
  ReleaseWobble = 21,
  Poop = 22,
  Smacking = 23,
  Landing = 25,
}

const BASE_MASTER_GAIN = 0.42;

const pico8 = new Pico8(sfx, music);
const audioCtx = pico8.ctx;

let curTrack: Pico8AudioSource | null = null;
let userMuted = false;
let owaLevel = 1;
let owaMuted = false;

export let globalVolume: number = BASE_MASTER_GAIN;

const muteListeners = new Set<(muted: boolean) => void>();

const globalGainNode = audioCtx.createGain();
globalGainNode.connect(audioCtx.destination);

Object.defineProperty(audioCtx, "destination", {
  get: () => globalGainNode,
  configurable: true,
});

const applyVolume = (): void => {
  const effectiveMuted = userMuted || owaMuted || owaLevel <= 0.001;
  const target = effectiveMuted ? 0 : BASE_MASTER_GAIN * Math.max(0, Math.min(1, owaLevel));
  globalVolume = target;
  try {
    globalGainNode.gain.setTargetAtTime(target, audioCtx.currentTime, 0.02);
  } catch {
    globalGainNode.gain.value = target;
  }
  for (const listener of muteListeners) {
    listener(userMuted || owaMuted);
  }
};

// Read initial OWA volume seed from window.name if provided by host iframe
try {
  if (typeof window !== "undefined" && window.name) {
    const seed = JSON.parse(window.name) as { owa?: string; volume?: number; level?: number; muted?: boolean };
    if (seed && typeof seed === "object") {
      if (typeof seed.level === "number") owaLevel = seed.level;
      else if (typeof seed.volume === "number") owaLevel = seed.volume;
      if (typeof seed.muted === "boolean") owaMuted = seed.muted;
    }
  }
} catch {
  // Ignore non-JSON window.name
}

applyVolume();

// Listen for OWA host volume slider / mute updates
if (typeof window !== "undefined") {
  window.addEventListener("message", (event: MessageEvent) => {
    const data = event.data;
    if (!data || typeof data !== "object") return;
    if (data.owa === "volume") {
      if (typeof data.level === "number") owaLevel = data.level;
      else if (typeof data.volume === "number") owaLevel = data.volume;
      if (typeof data.muted === "boolean") owaMuted = data.muted;
      applyVolume();
    }
  });
}

export const isMuted = (): boolean => userMuted || owaMuted;

export const onMuteChange = (listener: (muted: boolean) => void): (() => void) => {
  muteListeners.add(listener);
  return () => muteListeners.delete(listener);
};

export const playSound = (index: number): void => {
  if (userMuted || owaMuted || owaLevel <= 0.001) return;
  try {
    pico8.sfx(index);
  } catch {
    // Ignore transient audio scheduling issues
  }
};

export const playMusic = (trackNo: number = 0): void => {
  stopMusic();
  try {
    curTrack = pico8.music(trackNo);
  } catch {
    curTrack = null;
  }
};

export const stopMusic = (): void => {
  if (curTrack) {
    try {
      curTrack.stop();
    } catch {
      // Already stopped
    }
    curTrack = null;
  }
};

export const toggleMute = (): boolean => {
  userMuted = !userMuted;
  applyVolume();
  return isMuted();
};

export const unlockAudio = (): false | Promise<void> =>
  audioCtx.state === "suspended" ? audioCtx.resume().catch(() => {}) : false;
