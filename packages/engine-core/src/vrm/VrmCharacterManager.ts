import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRM, VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import {
  VRMAnimation,
  VRMAnimationLoaderPlugin,
  createVRMAnimationClip
} from "@pixiv/three-vrm-animation";
import type {
  AssetEntry,
  CharacterInstance,
  ExpressionPresetName,
  VrmBoneName
} from "@vrmstage/project-schema";
import { createDemoHumanoid, type HumanoidRigHandle } from "./DemoHumanoid.js";
import { ProceduralAnimator } from "./ProceduralAnimator.js";
import { BoneAttachmentManager } from "./BoneAttachmentManager.js";
import { ShaderRegistry } from "../shaders/ShaderRegistry.js";

const STANDARD_EXPRESSION_PRESETS: ExpressionPresetName[] = [
  "happy",
  "angry",
  "sad",
  "relaxed",
  "surprised"
];

function cloneCharacterConfig(cfg: CharacterInstance): CharacterInstance {
  return {
    ...cfg,
    position: [...cfg.position],
    expressionWeights: { ...(cfg.expressionWeights ?? {}) },
    poseOverrides: cfg.poseOverrides ? { ...cfg.poseOverrides } : undefined
  };
}

function buildExpressionWeightsForPreset(
  currentWeights: Record<string, number> | undefined,
  expression: ExpressionPresetName
): Record<string, number> {
  const next: Record<string, number> = { ...(currentWeights ?? {}) };
  for (const preset of STANDARD_EXPRESSION_PRESETS) {
    delete next[preset];
  }
  if (expression !== "neutral") {
    next[expression] = 0.9;
  }
  return next;
}

export interface LoadedCharacterRuntime {
  id: string;
  config: CharacterInstance;
  authoredConfig: CharacterInstance;
  container: THREE.Group;
  vrm: VRM | null;
  demoRig: HumanoidRigHandle | null;
  mixer: THREE.AnimationMixer | null;
  activeVrmaKey: string | null;
  loadingVrmaKey: string | null;
  lastAppliedExpression: ExpressionPresetName;
  proceduralAnimator: ProceduralAnimator;
  attachmentManager: BoneAttachmentManager;
  loadedAssetId: string;
  lastSyncedPosition: [number, number, number];
  lastSyncedRotationYDeg: number;
  blinkTimer: number;
  talkingIntensity: number;
  getBone: (bone: VrmBoneName) => THREE.Object3D | null;
  getHeadWorldPosition: (out?: THREE.Vector3) => THREE.Vector3;
}

/**
 * Loads and updates VRM 0.x / 1.0 avatars, VRMA animations, built-in DemoHumanoid,
 * facial expressions, automatic blink, lip-sync, SpringBones wind, shaders, and bone attachments.
 */
export class VrmCharacterManager {
  private scene: THREE.Scene;
  private shaderRegistry: ShaderRegistry;
  private characters = new Map<string, LoadedCharacterRuntime>();
  private vrmaCache = new Map<string, VRMAnimation>();
  private lastAssets: AssetEntry[] = [];
  private gltfLoader: GLTFLoader;
  private vrmaLoader: GLTFLoader;
  private onError?: (msg: string) => void;

  constructor(scene: THREE.Scene, shaderRegistry: ShaderRegistry, onError?: (msg: string) => void) {
    this.scene = scene;
    this.shaderRegistry = shaderRegistry;
    this.onError = onError;

    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.register((parser) => new VRMLoaderPlugin(parser));

    this.vrmaLoader = new GLTFLoader();
    this.vrmaLoader.register((parser) => new VRMAnimationLoaderPlugin(parser));
  }

  getCharacter(id: string): LoadedCharacterRuntime | undefined {
    return this.characters.get(id);
  }

  getAllCharacters(): LoadedCharacterRuntime[] {
    return Array.from(this.characters.values());
  }

  resetCharactersToConfig(): void {
    for (const rt of this.characters.values()) {
      const authored = rt.authoredConfig;
      rt.container.position.set(authored.position[0], authored.position[1], authored.position[2]);
      rt.container.rotation.y = THREE.MathUtils.degToRad(authored.rotationYDeg);
      rt.lastSyncedPosition = [...authored.position];
      rt.lastSyncedRotationYDeg = authored.rotationYDeg;
      rt.config = {
        ...cloneCharacterConfig(authored),
        controllerMode: rt.config.controllerMode
      };
      this.applyExpressions(rt);
      this.syncVrmaAnimation(rt, this.lastAssets);
    }
  }

  syncCharacters(instances: CharacterInstance[], assets: AssetEntry[]): void {
    this.lastAssets = assets;
    const incomingIds = new Set(instances.map((c) => c.id));

    for (const [id, runtime] of this.characters.entries()) {
      if (!incomingIds.has(id)) {
        this.disposeRuntime(runtime);
        this.characters.delete(id);
      }
    }

    for (const cfg of instances) {
      const existing = this.characters.get(cfg.id);
      if (!existing) {
        const runtime = this.createRuntime(cfg, assets);
        this.characters.set(cfg.id, runtime);
        continue;
      }

      const posChanged =
        cfg.position[0] !== existing.lastSyncedPosition[0] ||
        cfg.position[1] !== existing.lastSyncedPosition[1] ||
        cfg.position[2] !== existing.lastSyncedPosition[2];
      const rotChanged = cfg.rotationYDeg !== existing.lastSyncedRotationYDeg;

      existing.authoredConfig = cloneCharacterConfig(cfg);
      existing.config = cloneCharacterConfig(cfg);
      // Preserve live controller/AI positions unless user explicitly changed spawn coordinates in editor
      if (cfg.controllerMode !== "third_person" && (posChanged || rotChanged)) {
        existing.container.position.set(cfg.position[0], cfg.position[1], cfg.position[2]);
        existing.container.rotation.y = THREE.MathUtils.degToRad(cfg.rotationYDeg);
        existing.lastSyncedPosition = [...cfg.position];
        existing.lastSyncedRotationYDeg = cfg.rotationYDeg;
      }
      existing.container.scale.setScalar(cfg.scale || 1);

      if (existing.loadedAssetId !== cfg.assetId) {
        this.loadAvatarAsset(existing, cfg.assetId, assets);
      } else {
        this.applyExpressions(existing);
        this.applyShader(existing);
        existing.attachmentManager.sync(
          cfg.attachments,
          existing.getBone,
          existing.container,
          assets,
          this.onError
        );
        this.syncVrmaAnimation(existing, assets);
      }
    }
  }

  setTalkingIntensity(characterId: string | undefined, intensity: number): void {
    for (const rt of this.characters.values()) {
      if (!characterId || rt.id === characterId || rt.config.name.toLowerCase() === characterId.toLowerCase()) {
        rt.talkingIntensity = intensity;
      } else {
        rt.talkingIntensity = 0;
      }
    }
  }

  setCharacterAnimation(characterId: string, animation: string, expression?: ExpressionPresetName): void {
    const rt = this.characters.get(characterId);
    if (!rt) return;
    const nextExpression = expression ?? rt.config.expression;
    const nextWeights =
      expression !== undefined
        ? buildExpressionWeightsForPreset(rt.config.expressionWeights, expression)
        : rt.config.expressionWeights;
    rt.config = {
      ...rt.config,
      animation,
      expression: nextExpression,
      expressionWeights: nextWeights
    };
    this.applyExpressions(rt);
    this.syncVrmaAnimation(rt, this.lastAssets);
  }

  private createRuntime(cfg: CharacterInstance, assets: AssetEntry[]): LoadedCharacterRuntime {
    const authored = cloneCharacterConfig(cfg);
    const live = cloneCharacterConfig(cfg);
    const container = new THREE.Group();
    container.name = `Character_${cfg.id}`;
    container.position.set(cfg.position[0], cfg.position[1], cfg.position[2]);
    container.rotation.y = THREE.MathUtils.degToRad(cfg.rotationYDeg);
    container.scale.setScalar(cfg.scale || 1);
    this.scene.add(container);

    const runtime: LoadedCharacterRuntime = {
      id: cfg.id,
      config: live,
      authoredConfig: authored,
      container,
      vrm: null,
      demoRig: null,
      mixer: null,
      activeVrmaKey: null,
      loadingVrmaKey: null,
      lastAppliedExpression: cfg.expression,
      proceduralAnimator: new ProceduralAnimator(),
      attachmentManager: new BoneAttachmentManager(this.shaderRegistry),
      loadedAssetId: "",
      lastSyncedPosition: [...cfg.position],
      lastSyncedRotationYDeg: cfg.rotationYDeg,
      blinkTimer: Math.random() * 3,
      talkingIntensity: 0,
      getBone: (boneName: VrmBoneName) => {
        if (runtime.vrm) {
          return runtime.vrm.humanoid.getNormalizedBoneNode(boneName) ?? null;
        }
        return runtime.demoRig?.getBone(boneName) ?? null;
      },
      getHeadWorldPosition: (out = new THREE.Vector3()) => {
        const headBone = runtime.getBone("head");
        if (headBone) {
          headBone.getWorldPosition(out);
          out.y += runtime.vrm ? 0.08 : 0.14;
          return out;
        }
        runtime.container.getWorldPosition(out);
        out.y += 1.48 * (runtime.config.scale || 1);
        return out;
      }
    };

    this.loadAvatarAsset(runtime, cfg.assetId, assets);
    return runtime;
  }

  private clearAvatarVisual(runtime: LoadedCharacterRuntime): void {
    if (runtime.vrm) {
      runtime.container.remove(runtime.vrm.scene);
      VRMUtils.deepDispose(runtime.vrm.scene);
      runtime.vrm = null;
    }
    if (runtime.demoRig) {
      runtime.container.remove(runtime.demoRig.root);
      runtime.demoRig.dispose();
      runtime.demoRig = null;
    }
    runtime.mixer = null;
    runtime.activeVrmaKey = null;
    runtime.loadingVrmaKey = null;
    runtime.proceduralAnimator.reset();
  }

  private loadAvatarAsset(runtime: LoadedCharacterRuntime, assetId: string, assets: AssetEntry[]): void {
    runtime.loadedAssetId = assetId;
    const asset = assets.find((a) => a.id === assetId && a.kind === "vrm");

    if (!asset || assetId === "builtin:demo-humanoid") {
      this.clearAvatarVisual(runtime);
      const demo = createDemoHumanoid();
      runtime.demoRig = demo;
      runtime.container.add(demo.root);
      this.applyExpressions(runtime);
      this.applyShader(runtime);
      runtime.attachmentManager.sync(
        runtime.config.attachments,
        runtime.getBone,
        runtime.container,
        assets,
        this.onError
      );
      return;
    }

    this.gltfLoader.load(
      asset.url,
      (gltf) => {
        if (runtime.loadedAssetId !== assetId) return;
        const vrm = gltf.userData.vrm as VRM | undefined;
        if (!vrm) {
          this.onError?.(`El archivo '${asset.name}' no contiene datos VRM válidos.`);
          return;
        }
        this.clearAvatarVisual(runtime);

        // Safe lightweight optimization & VRM 0.x facing normalization
        VRMUtils.removeUnnecessaryVertices(gltf.scene);
        VRMUtils.combineSkeletons(gltf.scene);
        VRMUtils.rotateVRM0(vrm);

        vrm.scene.traverse((obj) => {
          obj.frustumCulled = false;
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });

        runtime.vrm = vrm;
        runtime.mixer = new THREE.AnimationMixer(vrm.scene);
        runtime.container.add(vrm.scene);

        this.applyExpressions(runtime);
        this.applyShader(runtime);
        runtime.attachmentManager.sync(
          runtime.config.attachments,
          runtime.getBone,
          runtime.container,
          assets,
          this.onError
        );
        this.syncVrmaAnimation(runtime, assets);
      },
      undefined,
      (err) => {
        this.onError?.(`Error cargando modelo VRM '${asset.name}': ${String(err)}`);
      }
    );
  }

  private syncVrmaAnimation(runtime: LoadedCharacterRuntime, assets: AssetEntry[]): void {
    const anim = runtime.config.animation;
    if (!anim.startsWith("vrma:") || !runtime.vrm || !runtime.mixer) {
      runtime.loadingVrmaKey = null;
      if (runtime.activeVrmaKey && runtime.mixer) {
        runtime.mixer.stopAllAction();
        runtime.activeVrmaKey = null;
      }
      return;
    }

    const assetId = anim.slice(5);
    if (runtime.activeVrmaKey === assetId || runtime.loadingVrmaKey === assetId) return;
    const asset = assets.find((a) => a.id === assetId && a.kind === "vrma");
    if (!asset) {
      runtime.loadingVrmaKey = null;
      if (runtime.activeVrmaKey && runtime.mixer) {
        runtime.mixer.stopAllAction();
        runtime.activeVrmaKey = null;
      }
      return;
    }

    const applyClip = (vrmAnim: VRMAnimation) => {
      if (runtime.loadingVrmaKey === assetId) {
        runtime.loadingVrmaKey = null;
      }
      if (!runtime.vrm || !runtime.mixer || runtime.config.animation !== `vrma:${assetId}`) {
        return;
      }
      const clip = createVRMAnimationClip(vrmAnim, runtime.vrm);
      runtime.mixer.stopAllAction();
      const action = runtime.mixer.clipAction(clip);
      action.reset().fadeIn(0.25).play();
      runtime.activeVrmaKey = assetId;
    };

    const cached = this.vrmaCache.get(asset.url);
    if (cached) {
      runtime.loadingVrmaKey = null;
      applyClip(cached);
      return;
    }

    runtime.loadingVrmaKey = assetId;
    this.vrmaLoader.load(
      asset.url,
      (gltf) => {
        const vrmAnims = gltf.userData.vrmAnimations as VRMAnimation[] | undefined;
        if (!vrmAnims || vrmAnims.length === 0) {
          if (runtime.loadingVrmaKey === assetId) {
            runtime.loadingVrmaKey = null;
          }
          this.onError?.(`El archivo '${asset.name}' no contiene animaciones VRMA.`);
          return;
        }
        this.vrmaCache.set(asset.url, vrmAnims[0]);
        applyClip(vrmAnims[0]);
      },
      undefined,
      (err) => {
        if (runtime.loadingVrmaKey === assetId) {
          runtime.loadingVrmaKey = null;
        }
        this.onError?.(`Error cargando animación VRMA '${asset.name}': ${String(err)}`);
      }
    );
  }

  private applyExpressions(runtime: LoadedCharacterRuntime): void {
    const expr = runtime.config.expression;
    const weights = runtime.config.expressionWeights ?? {};
    runtime.lastAppliedExpression = expr;

    if (runtime.demoRig) {
      runtime.demoRig.setExpression(expr, weights);
    }
    if (runtime.vrm?.expressionManager) {
      const em = runtime.vrm.expressionManager;
      for (const p of STANDARD_EXPRESSION_PRESETS) {
        const manualWeight = weights[p];
        const value = manualWeight !== undefined ? manualWeight : p === expr ? 0.85 : 0;
        em.setValue(p, THREE.MathUtils.clamp(value, 0, 1));
      }
      // Also apply any custom blendshape weights stored in expressionWeights
      for (const [key, val] of Object.entries(weights)) {
        if (!STANDARD_EXPRESSION_PRESETS.includes(key as ExpressionPresetName)) {
          em.setValue(key, THREE.MathUtils.clamp(val, 0, 1));
        }
      }
    }
  }

  private applyShader(runtime: LoadedCharacterRuntime): void {
    const targetRoot = runtime.vrm?.scene ?? runtime.demoRig?.root;
    if (!targetRoot) return;
    this.shaderRegistry.applyToObject(targetRoot, runtime.config.shaderOverride);
  }

  update(
    dt: number,
    timeSec: number,
    wind: THREE.Vector3,
    camera: THREE.Camera,
    audioAmplitude = 0,
    activeSpeakerId?: string
  ): void {
    let hasTargetedSpeaker = Boolean(activeSpeakerId);
    if (!hasTargetedSpeaker) {
      for (const c of this.characters.values()) {
        if (c.talkingIntensity > 0.01) {
          hasTargetedSpeaker = true;
          break;
        }
      }
    }

    for (const rt of this.characters.values()) {
      // Reconcile runtime mutations (e.g. CharacterController or direct config edits)
      if (rt.config.animation.startsWith("vrma:")) {
        const requestedId = rt.config.animation.slice(5);
        if (rt.vrm && rt.activeVrmaKey !== requestedId && rt.loadingVrmaKey !== requestedId) {
          this.syncVrmaAnimation(rt, this.lastAssets);
        }
      } else if (rt.activeVrmaKey !== null || rt.loadingVrmaKey !== null) {
        this.syncVrmaAnimation(rt, this.lastAssets);
      }

      if (rt.lastAppliedExpression !== rt.config.expression) {
        rt.config = {
          ...rt.config,
          expressionWeights: buildExpressionWeightsForPreset(
            rt.config.expressionWeights,
            rt.config.expression
          )
        };
        this.applyExpressions(rt);
      }

      // Automatic natural blink
      rt.blinkTimer -= dt;
      let blink = 0;
      if (rt.blinkTimer <= 0) {
        const phase = -rt.blinkTimer / 0.16;
        if (phase >= 1) {
          rt.blinkTimer = 2.6 + Math.random() * 3.4;
        } else {
          blink = Math.sin(phase * Math.PI);
        }
      }

      // Lip-sync driven by real audio/blip amplitude scoped to the active speaker
      const matchesVoiceSpeaker =
        Boolean(activeSpeakerId) &&
        (rt.id === activeSpeakerId ||
          rt.config.name.toLowerCase() === activeSpeakerId!.toLowerCase());
      const isSpeaking = rt.talkingIntensity > 0.01 || matchesVoiceSpeaker;
      const allowAudioLipSync = audioAmplitude > 0.02 && (isSpeaking || !hasTargetedSpeaker);
      const mouthOpen = allowAudioLipSync
        ? Math.min(1, audioAmplitude * 1.15) *
          (isSpeaking ? Math.max(0.85, rt.talkingIntensity) : 0.85)
        : rt.talkingIntensity > 0.01
          ? (0.35 + 0.65 * Math.abs(Math.sin(timeSec * 18))) * rt.talkingIntensity
          : 0;

      if (rt.vrm) {
        if (rt.activeVrmaKey && rt.mixer) {
          rt.mixer.update(dt);
        } else {
          rt.proceduralAnimator.update(
            rt.config.animation,
            dt,
            rt.getBone,
            true,
            rt.config.poseOverrides
          );
        }

        // LookAt camera if enabled
        if (rt.vrm.lookAt) {
          rt.vrm.lookAt.target = rt.config.lookAtCamera ? camera : null;
        }

        // Apply blink + lip-sync to VRM expressionManager
        if (rt.vrm.expressionManager) {
          rt.vrm.expressionManager.setValue("blink", blink);
          rt.vrm.expressionManager.setValue("aa", mouthOpen);
          rt.vrm.expressionManager.setValue(
            "ou",
            mouthOpen > 0.01 ? mouthOpen * 0.25 * (0.5 + 0.5 * Math.sin(timeSec * 9)) : 0
          );
        }

        // Inject global scene wind into VRM SpringBones
        if (rt.vrm.springBoneManager) {
          const windScale = rt.config.springBoneWindScale ?? 1;
          for (const joint of rt.vrm.springBoneManager.joints) {
            joint.settings.gravityDir.set(
              wind.x * 0.25 * windScale,
              -1,
              wind.z * 0.25 * windScale
            ).normalize();
          }
        }

        rt.vrm.update(dt);
      } else if (rt.demoRig) {
        rt.proceduralAnimator.update(
          rt.config.animation,
          dt,
          rt.getBone,
          false,
          rt.config.poseOverrides
        );
        rt.demoRig.setBlink(blink);
        rt.demoRig.setMouthOpen(mouthOpen);
      }

      // Update bone-attached accessories, spring physics, and bone-attached particles
      rt.attachmentManager.update(dt, wind);
    }
  }

  private disposeRuntime(runtime: LoadedCharacterRuntime): void {
    runtime.attachmentManager.dispose();
    this.clearAvatarVisual(runtime);
    this.scene.remove(runtime.container);
  }

  dispose(): void {
    for (const rt of this.characters.values()) {
      this.disposeRuntime(rt);
    }
    this.characters.clear();
    this.vrmaCache.clear();
  }
}
