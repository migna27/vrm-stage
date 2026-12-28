import type { CinematicChain, CinematicStep } from "@vrmstage/project-schema";

export interface CinematicCallbacks {
  onStepExecute: (step: CinematicStep, index: number, total: number) => void;
  onComplete: (cinematicId: string) => void;
  onStop?: () => void;
}

/**
 * Simple step-chaining cinematic sequencer.
 * Executes steps in order; steps marked `parallel: true` trigger immediately alongside the next step.
 */
export class CinematicPlayer {
  private chain: CinematicChain | null = null;
  private currentIndex = -1;
  private stepTimer = 0;
  private playing = false;
  private callbacks: CinematicCallbacks;

  constructor(callbacks: CinematicCallbacks) {
    this.callbacks = callbacks;
  }

  isPlaying(): boolean {
    return this.playing;
  }

  play(chain: CinematicChain): void {
    this.chain = chain;
    this.currentIndex = -1;
    this.stepTimer = 0;
    this.playing = true;
    this.advanceStep();
  }

  stop(): void {
    if (!this.playing) return;
    this.playing = false;
    this.chain = null;
    this.currentIndex = -1;
    this.stepTimer = 0;
    this.callbacks.onStop?.();
  }

  update(dt: number): void {
    if (!this.playing || !this.chain) return;
    this.stepTimer -= dt;
    if (this.stepTimer <= 0) {
      this.advanceStep();
    }
  }

  private advanceStep(): void {
    if (!this.chain) return;

    while (this.currentIndex + 1 < this.chain.steps.length) {
      this.currentIndex++;
      const step = this.chain.steps[this.currentIndex];
      this.callbacks.onStepExecute(step, this.currentIndex, this.chain.steps.length);

      if (step.parallel && this.currentIndex + 1 < this.chain.steps.length) {
        continue;
      }

      this.stepTimer = Math.max(0.05, step.durationSec || 0.5);
      return;
    }

    const finishedId = this.chain.id;
    this.playing = false;
    this.chain = null;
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
