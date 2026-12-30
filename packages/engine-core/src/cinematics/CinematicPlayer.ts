import type { CinematicChain, CinematicStep } from "@vrmstage/project-schema";

export type CinematicTrackId = "camera" | "animation" | "dialogue" | "effect" | "other";

export interface CinematicTimelineSpan {
  step: CinematicStep;
  index: number;
  startSec: number;
  durationSec: number;
  endSec: number;
  track: CinematicTrackId;
}

export interface CinematicProgressInfo {
  cinematicId: string;
  elapsedSec: number;
  totalDuration: number;
  stepIndex: number;
  totalSteps: number;
  stepLabel?: string;
}

export function getCinematicStepTrack(type: CinematicStep["type"]): CinematicTrackId {
  if (type === "camera" || type === "animation" || type === "dialogue" || type === "effect") {
    return type;
  }
  return "other";
}

export function computeCinematicTimeline(chain: CinematicChain): {
  totalDuration: number;
  spans: CinematicTimelineSpan[];
} {
  const spans: CinematicTimelineSpan[] = [];
  let cursor = 0;
  for (let index = 0; index < chain.steps.length; index++) {
    const step = chain.steps[index];
    const durationSec = Math.max(0.05, step.durationSec || 0.5);
    const startSec = cursor;
    const endSec = startSec + durationSec;
    spans.push({
      step,
      index,
      startSec,
      durationSec,
      endSec,
      track: getCinematicStepTrack(step.type)
    });
    if (!(step.parallel && index + 1 < chain.steps.length)) {
      cursor += durationSec;
    }
  }
  const totalDuration = spans.reduce((max, s) => Math.max(max, s.endSec), 0);
  return { totalDuration, spans };
}

export interface CinematicCallbacks {
  onStepExecute: (step: CinematicStep, index: number, total: number) => void;
  onProgress?: (info: CinematicProgressInfo) => void;
  onComplete: (cinematicId: string) => void;
  onStop?: () => void;
}

/**
 * Step-chaining cinematic sequencer with timeline computation, progress reporting, and play-from-step.
 * Executes steps in order; steps marked `parallel: true` trigger immediately alongside the next step.
 */
export class CinematicPlayer {
  private chain: CinematicChain | null = null;
  private spans: CinematicTimelineSpan[] = [];
  private currentIndex = -1;
  private stepTimer = 0;
  private elapsedSec = 0;
  private totalDuration = 0;
  private progressAccum = 0;
  private playing = false;
  private callbacks: CinematicCallbacks;

  constructor(callbacks: CinematicCallbacks) {
    this.callbacks = callbacks;
  }

  isPlaying(): boolean {
    return this.playing;
  }

  play(chain: CinematicChain): void {
    this.playFromStep(chain, 0);
  }

  playFromStep(chain: CinematicChain, startStepIndex = 0): void {
    if (chain.steps.length === 0) {
      this.callbacks.onComplete(chain.id);
      return;
    }
    const { totalDuration, spans } = computeCinematicTimeline(chain);
    const clampedStart = Math.max(
      0,
      Math.min(chain.steps.length - 1, Math.floor(startStepIndex))
    );
    this.chain = chain;
    this.spans = spans;
    this.totalDuration = totalDuration;
    this.elapsedSec = spans[clampedStart]?.startSec ?? 0;
    this.currentIndex = clampedStart - 1;
    this.stepTimer = 0;
    this.progressAccum = 0;
    this.playing = true;
    this.advanceStep();
  }

  stop(): void {
    if (!this.playing) return;
    this.playing = false;
    this.chain = null;
    this.spans = [];
    this.currentIndex = -1;
    this.stepTimer = 0;
    this.elapsedSec = 0;
    this.totalDuration = 0;
    this.progressAccum = 0;
    this.callbacks.onStop?.();
  }

  update(dt: number): void {
    if (!this.playing || !this.chain) return;
    this.elapsedSec = Math.min(this.totalDuration, this.elapsedSec + dt);
    this.progressAccum += dt;
    this.stepTimer -= dt;
    if (this.stepTimer <= 0) {
      this.advanceStep();
      return;
    }
    if (this.progressAccum >= 0.05) {
      this.progressAccum = 0;
      this.emitProgress();
    }
  }

  private emitProgress(): void {
    if (!this.chain || this.currentIndex < 0) return;
    const step = this.chain.steps[this.currentIndex];
    this.callbacks.onProgress?.({
      cinematicId: this.chain.id,
      elapsedSec: this.elapsedSec,
      totalDuration: this.totalDuration,
      stepIndex: this.currentIndex,
      totalSteps: this.chain.steps.length,
      stepLabel: step?.label
    });
  }

  private advanceStep(): void {
    if (!this.chain) return;

    while (this.currentIndex + 1 < this.chain.steps.length) {
      this.currentIndex++;
      const step = this.chain.steps[this.currentIndex];
      this.elapsedSec = this.spans[this.currentIndex]?.startSec ?? this.elapsedSec;
      this.callbacks.onStepExecute(step, this.currentIndex, this.chain.steps.length);
      this.progressAccum = 0;
      this.emitProgress();

      if (step.parallel && this.currentIndex + 1 < this.chain.steps.length) {
        continue;
      }

      this.stepTimer = Math.max(0.05, step.durationSec || 0.5);
      return;
    }

    const finishedId = this.chain.id;
    this.playing = false;
    this.chain = null;
    this.spans = [];
    this.elapsedSec = 0;
    this.totalDuration = 0;
    this.progressAccum = 0;
    this.callbacks.onComplete(finishedId);
  }
}

/**
 * Captures the WebGL canvas directly to a pre-recorded .webm video while playing a cinematic chain.
 */
export class CinematicRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: BlobPart[] = [];

  start(canvas: HTMLCanvasElement, fps = 60): void {
    if (typeof MediaRecorder === "undefined" || typeof canvas.captureStream !== "function") {
      throw new Error("Este entorno no soporta MediaRecorder / captureStream para grabar video.");
    }

    const stream = canvas.captureStream(fps);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : MediaRecorder.isTypeSupported("video/webm;codecs=vp8")
        ? "video/webm;codecs=vp8"
        : "video/webm";

    this.chunks = [];
    this.recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6_000_000 });
    this.recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) {
        this.chunks.push(ev.data);
      }
    };
    this.recorder.start(100);
  }

  stop(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      if (!this.recorder) {
        reject(new Error("No hay una grabación activa."));
        return;
      }
      const rec = this.recorder;
      this.recorder = null;
      rec.onstop = () => {
        const blob = new Blob(this.chunks, { type: rec.mimeType || "video/webm" });
        this.chunks = [];
        resolve(blob);
      };
      rec.stop();
    });
  }

  isRecording(): boolean {
    return this.recorder !== null && this.recorder.state === "recording";
  }
}
