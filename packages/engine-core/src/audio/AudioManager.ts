import type {
  AssetEntry,
  BgmPresetId,
  SceneAudioConfig,
  SfxPresetId
} from "@vrmstage/project-schema";

export interface AudioManagerState {
  bgmPreset: BgmPresetId;
  bgmAssetUrl: string | null;
  bgmVolume: number;
  sfxVolume: number;
  voiceBlipEnabled: boolean;
  muted: boolean;
}

const BGM_PATTERNS: Record<
  Exclude<BgmPresetId, "none">,
  { notes: number[]; tempoMs: number; wave: OscillatorType; cutoff: number; gain: number }
> = {
  anime_chill: {
    notes: [261.63, 293.66, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66],
    tempoMs: 560,
    wave: "triangle",
    cutoff: 1200,
    gain: 0.09
  },
  cyber_pulse: {
    notes: [110.0, 110.0, 130.81, 146.83, 164.81, 146.83, 130.81, 98.0],
    tempoMs: 260,
    wave: "sawtooth",
    cutoff: 680,
    gain: 0.06
  },
  shrine_breeze: {
    notes: [293.66, 329.63, 392.0, 493.88, 587.33, 493.88, 392.0, 329.63],
    tempoMs: 740,
    wave: "sine",
    cutoff: 1500,
    gain: 0.08
  },
  dramatic_tension: {
    notes: [146.83, 155.56, 174.61, 155.56, 130.81, 138.59, 146.83, 110.0],
    tempoMs: 480,
    wave: "triangle",
    cutoff: 720,
    gain: 0.09
  }
};

function clamp01(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(1, val));
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Headless-safe WebAudio engine for procedural BGM loops, imported audio tracks,
 * one-shot SFX presets, and character-pitched Visual Novel voice blips.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private bgmEl: HTMLAudioElement | null = null;
  private synthTimer: ReturnType<typeof setInterval> | null = null;
  private synthStep = 0;
  private activeSynthPreset: BgmPresetId = "none";
  private lastBlipTimeMs = 0;

  private bgmPreset: BgmPresetId = "none";
  private bgmAssetUrl: string | null = null;
  private bgmVolume = 0.45;
  private sfxVolume = 0.7;
  private voiceBlipEnabled = true;
  private muted = false;

  private voiceAnalyser: AnalyserNode | null = null;
  private voiceDataArray: Uint8Array<ArrayBuffer> | null = null;
  private voiceEl: HTMLAudioElement | null = null;
  private voiceSourceNode: MediaElementAudioSourceNode | null = null;
  private blipPeakLevel = 0;
  private blipLastUpdateMs = 0;

  private canUseWebAudio(): boolean {
    return (
      typeof window !== "undefined" &&
      (typeof window.AudioContext === "function" ||
        typeof (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext === "function")
    );
  }

  private ensureContext(): AudioContext | null {
    if (!this.canUseWebAudio()) return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {
        // Autoplay restriction until user gesture — fail silently
      });
    }
    return this.ctx;
  }

  getState(): AudioManagerState {
    return {
      bgmPreset: this.bgmPreset,
      bgmAssetUrl: this.bgmAssetUrl,
      bgmVolume: this.bgmVolume,
      sfxVolume: this.sfxVolume,
      voiceBlipEnabled: this.voiceBlipEnabled,
      muted: this.muted
    };
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.bgmEl) {
      this.bgmEl.volume = this.muted ? 0 : this.bgmVolume;
    }
    if (this.muted) {
      this.stopSynthLoop();
    } else if (this.bgmAssetUrl) {
      this.startAudioElement(this.bgmAssetUrl);
    } else if (this.bgmPreset !== "none") {
      this.startSynthLoop(this.bgmPreset);
    }
  }

  setVolumes(bgmVolume: number, sfxVolume: number): void {
    this.bgmVolume = clamp01(bgmVolume);
    this.sfxVolume = clamp01(sfxVolume);
    if (this.bgmEl) {
      this.bgmEl.volume = this.muted ? 0 : this.bgmVolume;
    }
  }

  configure(config: SceneAudioConfig | undefined, assets: AssetEntry[] = []): void {
    if (!config) {
      this.bgmPreset = "none";
      this.bgmAssetUrl = null;
      this.stopBgm();
      return;
    }

    this.bgmVolume = clamp01(config.bgmVolume);
    this.sfxVolume = clamp01(config.sfxVolume);
    this.voiceBlipEnabled = config.voiceBlipEnabled;
    if (config.muted !== undefined) {
      this.muted = config.muted;
    }

    const asset = config.bgmAssetId
      ? assets.find((a) => a.id === config.bgmAssetId && a.kind === "audio")
      : undefined;
    const nextAssetUrl = asset?.url ?? null;

    if (nextAssetUrl !== this.bgmAssetUrl) {
      this.bgmAssetUrl = nextAssetUrl;
      this.stopSynthLoop();
      if (this.bgmAssetUrl) {
        this.startAudioElement(this.bgmAssetUrl);
      } else {
        this.stopAudioElement();
      }
    } else if (this.bgmEl) {
      this.bgmEl.volume = this.muted ? 0 : this.bgmVolume;
    }

    this.bgmPreset = config.bgmPreset;
    if (!this.bgmAssetUrl) {
      if (this.bgmPreset === "none" || this.muted) {
        this.stopSynthLoop();
      } else {
        this.startSynthLoop(this.bgmPreset);
      }
    }
  }

  playBgmPreset(preset: BgmPresetId): void {
    this.bgmPreset = preset;
    this.bgmAssetUrl = null;
    this.stopAudioElement();
    if (preset === "none" || this.muted) {
      this.stopSynthLoop();
      return;
    }
    this.startSynthLoop(preset);
  }

  stopBgm(): void {
    this.stopSynthLoop();
    this.stopAudioElement();
  }

  private startAudioElement(url: string): void {
    if (typeof window === "undefined" || typeof Audio === "undefined") return;
    if (!this.bgmEl || this.bgmEl.src !== url) {
      this.stopAudioElement();
      this.bgmEl = new Audio(url);
      this.bgmEl.loop = true;
    }
    this.bgmEl.volume = this.muted ? 0 : this.bgmVolume;
    if (!this.muted) {
      this.bgmEl.play().catch(() => {
        // Autoplay restriction until user gesture
      });
    }
  }

  private stopAudioElement(): void {
    if (this.bgmEl) {
      this.bgmEl.pause();
      this.bgmEl.src = "";
      this.bgmEl = null;
    }
  }

  private startSynthLoop(preset: Exclude<BgmPresetId, "none">): void {
    if (this.muted || !this.canUseWebAudio()) return;
    if (this.activeSynthPreset === preset && this.synthTimer) return;
    this.stopSynthLoop();

    const pat = BGM_PATTERNS[preset];
    this.activeSynthPreset = preset;
    this.synthStep = 0;

    const triggerNote = () => {
      if (this.muted) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const freq = pat.notes[this.synthStep % pat.notes.length];
      this.synthStep++;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = pat.wave;
      osc.frequency.setValueAtTime(freq, now);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(pat.cutoff, now);

      const peak = Math.max(0.0001, pat.gain * this.bgmVolume);
      const dur = pat.tempoMs / 1000;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.92);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + dur);
    };

    triggerNote();
    this.synthTimer = setInterval(triggerNote, pat.tempoMs);
  }

  private stopSynthLoop(): void {
    if (this.synthTimer) {
      clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
    this.activeSynthPreset = "none";
  }

  private playTone(
    freq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType,
    volumeScale: number,
    delaySec = 0
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
    }

    const peak = Math.max(0.0001, volumeScale * this.sfxVolume);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  playSfx(sfx: SfxPresetId): void {
    if (this.muted || this.sfxVolume <= 0) return;
    switch (sfx) {
      case "chime":
        this.playTone(659.25, 659.25, 0.22, "sine", 0.22, 0);
        this.playTone(987.77, 987.77, 0.34, "sine", 0.18, 0.09);
        break;
      case "confirm":
        this.playTone(523.25, 783.99, 0.16, "triangle", 0.2);
        break;
      case "select":
        this.playTone(620, 740, 0.075, "sine", 0.15);
        break;
      case "quest_complete":
        this.playTone(523.25, 523.25, 0.16, "triangle", 0.2, 0);
        this.playTone(659.25, 659.25, 0.16, "triangle", 0.2, 0.1);
        this.playTone(783.99, 783.99, 0.18, "triangle", 0.22, 0.2);
        this.playTone(1046.5, 1046.5, 0.42, "sine", 0.24, 0.3);
        break;
      case "magic_sparkle":
        this.playTone(880, 1320, 0.14, "sine", 0.16, 0);
        this.playTone(1174.66, 1760, 0.18, "sine", 0.14, 0.06);
        this.playTone(1567.98, 2093, 0.22, "sine", 0.12, 0.12);
        break;
      case "whoosh":
        this.playTone(260, 90, 0.22, "sawtooth", 0.1);
        break;
      case "footstep":
        this.playTone(125, 58, 0.07, "triangle", 0.14);
        break;
    }
  }

  playAudioClip(url: string): void {
    if (this.muted || this.sfxVolume <= 0 || typeof window === "undefined" || typeof Audio === "undefined") {
      return;
    }
    try {
      this.stopVoiceClip();
      const el = new Audio(url);
      el.crossOrigin = "anonymous";
      el.volume = this.sfxVolume;
      this.voiceEl = el;

      if (this.canUseWebAudio()) {
        const ctx = this.ensureContext();
        if (ctx) {
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.55;
          const src = ctx.createMediaElementSource(el);
          src.connect(analyser);
          analyser.connect(ctx.destination);
          this.voiceAnalyser = analyser;
          this.voiceDataArray = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
          this.voiceSourceNode = src;
        }
      }

      el.addEventListener("ended", () => {
        if (this.voiceEl === el) {
          this.stopVoiceClip();
        }
      });
      el.play().catch(() => {
        // Autoplay restriction or unsupported codec — fail silently
      });
    } catch {
      // Headless or restricted WebAudio environment — fail silently
    }
  }

  stopVoiceClip(): void {
    if (this.voiceSourceNode) {
      try {
        this.voiceSourceNode.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      this.voiceSourceNode = null;
    }
    if (this.voiceAnalyser) {
      try {
        this.voiceAnalyser.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      this.voiceAnalyser = null;
    }
    this.voiceDataArray = null;
    if (this.voiceEl) {
      this.voiceEl.pause();
      this.voiceEl.src = "";
      this.voiceEl = null;
    }
  }

  isVoiceClipPlaying(): boolean {
    return Boolean(this.voiceEl && !this.voiceEl.paused && !this.voiceEl.ended);
  }

  getVoiceAmplitude(): number {
    if (this.muted) return 0;

    const nowMs = Date.now();
    const elapsedMs = Math.max(0, nowMs - this.blipLastUpdateMs);
    const decayedBlipLevel =
      this.blipPeakLevel > 0.001 ? this.blipPeakLevel * Math.exp(-elapsedMs / 140) : 0;

    let analyserRms = 0;
    if (this.voiceAnalyser && this.voiceDataArray && this.voiceEl && !this.voiceEl.paused && !this.voiceEl.ended) {
      try {
        this.voiceAnalyser.getByteTimeDomainData(this.voiceDataArray);
        let sumSq = 0;
        for (let i = 0; i < this.voiceDataArray.length; i++) {
          const centered = (this.voiceDataArray[i] - 128) / 128;
          sumSq += centered * centered;
        }
        analyserRms = Math.min(1, Math.sqrt(sumSq / this.voiceDataArray.length) * 3.2);
      } catch {
        analyserRms = 0;
      }
    }

    return Math.max(0, Math.min(1, Math.max(analyserRms, decayedBlipLevel)));
  }

  playVoiceBlip(speakerName = "narrator"): void {
    if (this.muted || !this.voiceBlipEnabled || this.sfxVolume <= 0) return;
    const nowMs = Date.now();
    if (nowMs - this.lastBlipTimeMs < 55) return;
    this.lastBlipTimeMs = nowMs;
    this.blipPeakLevel = Math.min(1, 0.55 + Math.random() * 0.45);
    this.blipLastUpdateMs = nowMs;

    const basePitch = 320 + (hashString(speakerName.toLowerCase()) % 300);
    const jitter = ((nowMs % 37) - 18) * 1.4;
    this.playTone(basePitch + jitter, basePitch + jitter * 0.5, 0.055, "sine", 0.09);
  }

  dispose(): void {
    this.stopBgm();
    this.stopVoiceClip();
    if (this.ctx) {
      this.ctx.close().catch(() => {
        // Ignore close errors in restricted environments
      });
      this.ctx = null;
    }
  }
}
