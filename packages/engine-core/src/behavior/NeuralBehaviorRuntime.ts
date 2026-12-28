import {
  TINY_MLP_PRESETS,
  type AssetEntry,
  type NeuralBehaviorConfig,
  type TinyMlpWeights
} from "@vrmstage/project-schema";

export interface SensoryInputParams {
  distanceToPlayer: number;
  playerSpeed: number;
  isNightLighting: boolean;
  elapsedSec: number;
  affinity: number;
}

export interface NeuralDecisionResult {
  behaviorId: string;
  characterId: string;
  backend: "builtin_mlp" | "onnx_asset";
  inputs: number[];
  scores: number[];
  chosenIndex: number;
  chosenAction: string;
  inferenceMs: number;
}

export interface OnnxSessionLike {
  inputNames: readonly string[];
  outputNames: readonly string[];
  run(feeds: Record<string, unknown>): Promise<Record<string, { data: ArrayLike<number> }>>;
}

export type OnnxSessionFactory = (
  url: string
) => Promise<{ session: OnnxSessionLike; createTensor: (data: Float32Array, dims: number[]) => unknown }>;

export function softmax(logits: number[], temperature = 1.0): number[] {
  const t = Math.max(0.05, temperature);
  let maxVal = -Infinity;
  for (const v of logits) {
    const scaled = v / t;
    if (scaled > maxVal) maxVal = scaled;
  }
  const exps = logits.map((v) => Math.exp(v / t - maxVal));
  const sum = exps.reduce((acc, v) => acc + v, 0) || 1;
  return exps.map((v) => v / sum);
}

export function buildSensoryInputVector(params: SensoryInputParams): number[] {
  const distNorm = Math.max(0, Math.min(1.5, params.distanceToPlayer / 8));
  const speedNorm = Math.max(0, Math.min(1.5, params.playerSpeed / 5));
  const isNight = params.isNightLighting ? 1 : 0;
  const waveSin = Math.sin(params.elapsedSec * 0.7);
  const affinityNorm = Math.max(-1, Math.min(1, params.affinity / 10));
  const energyCos = 0.5 + 0.5 * Math.cos(params.elapsedSec * 0.35);
  return [distNorm, speedNorm, isNight, waveSin, affinityNorm, energyCos];
}

export function runTinyMlpForward(
  inputs: number[],
  weights: TinyMlpWeights,
  temperature = 0.9
): { logits: number[]; probs: number[]; actionIndex: number } {
  const hidden = new Array<number>(weights.hiddenSize);
  for (let h = 0; h < weights.hiddenSize; h++) {
    let sum = weights.b1[h] ?? 0;
    const row = weights.w1[h] ?? [];
    for (let i = 0; i < weights.inputSize; i++) {
      sum += (row[i] ?? 0) * (inputs[i] ?? 0);
    }
    hidden[h] = Math.tanh(sum);
  }

  const logits = new Array<number>(weights.outputSize);
  for (let o = 0; o < weights.outputSize; o++) {
    let sum = weights.b2[o] ?? 0;
    const row = weights.w2[o] ?? [];
    for (let h = 0; h < weights.hiddenSize; h++) {
      sum += (row[h] ?? 0) * hidden[h];
    }
    logits[o] = sum;
  }

  const probs = softmax(logits, temperature);
  let actionIndex = 0;
  let best = probs[0] ?? 0;
  for (let i = 1; i < probs.length; i++) {
    if (probs[i] > best) {
      best = probs[i];
      actionIndex = i;
    }
  }
  return { logits, probs, actionIndex };
}

async function defaultOnnxSessionFactory(url: string): Promise<{
  session: OnnxSessionLike;
  createTensor: (data: Float32Array, dims: number[]) => unknown;
}> {
  const ort = await import("onnxruntime-web");
  ort.env.wasm.numThreads = 1;

  let session: OnnxSessionLike;
  try {
    session = (await ort.InferenceSession.create(url, {
      executionProviders: ["webgpu", "wasm"]
    })) as unknown as OnnxSessionLike;
  } catch {
    session = (await ort.InferenceSession.create(url, {
      executionProviders: ["wasm"]
    })) as unknown as OnnxSessionLike;
  }

  return {
    session,
    createTensor: (data: Float32Array, dims: number[]) => new ort.Tensor("float32", data, dims)
  };
}

/**
 * Runs small neural behavior networks either via the zero-setup Built-in Tiny MLP
 * or real `.onnx` models loaded lazily via `onnxruntime-web` (WebGPU/WASM).
 */
export class NeuralBehaviorRuntime {
  private sessionCache = new Map<
    string,
    Promise<{
      session: OnnxSessionLike;
      createTensor: (data: Float32Array, dims: number[]) => unknown;
    }>
  >();
  private sessionFactory: OnnxSessionFactory;
  private onError?: (msg: string) => void;

  constructor(options?: {
    sessionFactory?: OnnxSessionFactory;
    onError?: (msg: string) => void;
  }) {
    this.sessionFactory = options?.sessionFactory ?? defaultOnnxSessionFactory;
    this.onError = options?.onError;
  }

  async evaluate(
    config: NeuralBehaviorConfig,
    rawInputs: number[],
    assets: AssetEntry[]
  ): Promise<NeuralDecisionResult> {
    const startMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    const paddedInputs = new Array<number>(Math.max(1, config.inputSize)).fill(0);
    for (let i = 0; i < paddedInputs.length; i++) {
      paddedInputs[i] = rawInputs[i] ?? 0;
    }

    if (config.backend === "onnx_asset" && config.onnxAssetId) {
      const asset = assets.find((a) => a.id === config.onnxAssetId && a.kind === "onnx");
      if (asset?.url) {
        try {
          let pending = this.sessionCache.get(asset.url);
          if (!pending) {
            pending = this.sessionFactory(asset.url);
            this.sessionCache.set(asset.url, pending);
          }
          const { session, createTensor } = await pending;
          const inputName = config.inputName?.trim() || session.inputNames[0] || "input";
          const outputName = config.outputName?.trim() || session.outputNames[0] || "logits";
          const tensor = createTensor(Float32Array.from(paddedInputs), [1, paddedInputs.length]);
          const outputs = await session.run({ [inputName]: tensor });
          const outData = outputs[outputName] ?? outputs[session.outputNames[0]];
          const rawScores = Array.from({ length: outData.data.length }, (_, i) =>
            Number(outData.data[i])
          );
          const probs = softmax(rawScores, config.temperature);
          let chosenIndex = 0;
          let best = probs[0] ?? 0;
          for (let i = 1; i < probs.length; i++) {
            if (probs[i] > best) {
              best = probs[i];
              chosenIndex = i;
            }
          }
          const endMs = typeof performance !== "undefined" ? performance.now() : Date.now();
          return {
            behaviorId: config.id,
            characterId: config.characterId,
            backend: "onnx_asset",
            inputs: paddedInputs,
            scores: probs,
            chosenIndex,
            chosenAction: config.actionLabels[chosenIndex] ?? `action_${chosenIndex}`,
            inferenceMs: Math.max(0.01, Math.round((endMs - startMs) * 100) / 100)
          };
        } catch (err) {
          this.sessionCache.delete(asset.url);
          this.onError?.(`Fallback a MLP integrado (ONNX falló): ${String(err)}`);
        }
      }
    }

    const weights = config.customWeights ?? TINY_MLP_PRESETS[config.mlpPreset] ?? TINY_MLP_PRESETS.curious_companion;
    const { probs, actionIndex } = runTinyMlpForward(paddedInputs, weights, config.temperature);
    const endMs = typeof performance !== "undefined" ? performance.now() : Date.now();

    return {
      behaviorId: config.id,
      characterId: config.characterId,
      backend: "builtin_mlp",
      inputs: paddedInputs,
      scores: probs,
      chosenIndex: actionIndex,
      chosenAction: config.actionLabels[actionIndex] ?? `action_${actionIndex}`,
      inferenceMs: Math.max(0.01, Math.round((endMs - startMs) * 100) / 100)
    };
  }

  dispose(): void {
    this.sessionCache.clear();
  }
}
