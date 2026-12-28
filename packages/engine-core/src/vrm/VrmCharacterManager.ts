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

export interface LoadedCharacterRuntime {
  id: string;
  config: CharacterInstance;
  container: THREE.Group;
  vrm: VRM | null;
  demoRig: HumanoidRigHandle | null;
  mixer: THREE.AnimationMixer | null;
  activeVrmaKey: string | null;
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
      rt.container.position.set(rt.config.position[0], rt.config.position[1], rt.config.position[2]);
      rt.container.rotation.y = THREE.MathUtils.degToRad(rt.config.rotationYDeg);
      rt.lastSyncedPosition = [...rt.config.position];
      rt.lastSyncedRotationYDeg = rt.config.rotationYDeg;
    }
  }

  syncCharacters(instances: CharacterInstance[], assets: AssetEntry[]): void {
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

      existing.config = cfg;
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
    rt.config = {
      ...rt.config,
      animation,
      expression: expression ?? rt.config.expression
    };
    this.applyExpressions(rt);
  }

  private createRuntime(cfg: CharacterInstance, assets: AssetEntry[]): LoadedCharacterRuntime {
    const container = new THREE.Group();
    container.name = `Character_${cfg.id}`;
    container.position.set(cfg.position[0], cfg.position[1], cfg.position[2]);
    container.rotation.y = THREE.MathUtils.degToRad(cfg.rotationYDeg);
    container.scale.setScalar(cfg.scale || 1);
    this.scene.add(container);

    const runtime: LoadedCharacterRuntime = {
      id: cfg.id,
      config: cfg,
      container,
      vrm: null,
      demoRig: null,
      mixer: null,
      activeVrmaKey: null,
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
      if (runtime.activeVrmaKey && runtime.mixer) {
        runtime.mixer.stopAllAction();
        runtime.activeVrmaKey = null;
      }
      return;
    }

    const assetId = anim.slice(5);
    if (runtime.activeVrmaKey === assetId) return;
    const asset = assets.find((a) => a.id === assetId && a.kind === "vrma");
    if (!asset) return;

    const applyClip = (vrmAnim: VRMAnimation) => {
      if (!runtime.vrm || !runtime.mixer) return;
      const clip = createVRMAnimationClip(vrmAnim, runtime.vrm);
      runtime.mixer.stopAllAction();
      const action = runtime.mixer.clipAction(clip);
      action.reset().fadeIn(0.25).play();
      runtime.activeVrmaKey = assetId;
    };

    const cached = this.vrmaCache.get(asset.url);
    if (cached) {
      applyClip(cached);
      return;
    }

    this.vrmaLoader.load(
      asset.url,
      (gltf) => {
        const vrmAnims = gltf.userData.vrmAnimations as VRMAnimation[] | undefined;
        if (!vrmAnims || vrmAnims.length === 0) {
          this.onError?.(`El archivo '${asset.name}' no contiene animaciones VRMA.`);
          return;
        }
        this.vrmaCache.set(asset.url, vrmAnims[0]);
        applyClip(vrmAnims[0]);
      },
      undefined,
      (err) => {
        this.onError?.(`Error cargando animación VRMA '${asset.name}': ${String(err)}`);
      }
    );
  }

  private applyExpressions(runtime: LoadedCharacterRuntime): void {
    const expr = runtime.config.expression;
    const weights = runtime.config.expressionWeights ?? {};

    if (runtime.demoRig) {
      runtime.demoRig.setExpression(expr, weights);
    }
    if (runtime.vrm?.expressionManager) {
      const em = runtime.vrm.expressionManager;
      const presets: ExpressionPresetName[] = [
        "happy",
        "angry",
        "sad",
        "relaxed",
        "surprised"
      ];
      for (const p of presets) {
        const manualWeight = weights[p];
        const value = manualWeight !== undefined ? manualWeight : p === expr ? 0.85 : 0;
        em.setValue(p, THREE.MathUtils.clamp(value, 0, 1));
      }
      // Also apply any custom blendshape weights stored in expressionWeights
      for (const [key, val] of Object.entries(weights)) {
        if (!presets.includes(key as ExpressionPresetName)) {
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
    audioAmplitude = 0
  ): void {
    for (const rt of this.characters.values()) {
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

      // Lip-sync driven by real audio/blip amplitude when available, with typewriter fallback
      const rawMouth =
        audioAmplitude > 0.02
          ? Math.min(1, audioAmplitude * 1.15)
          : rt.talkingIntensity > 0.01
            ? 0.35 + 0.65 * Math.abs(Math.sin(timeSec * 18))
            : 0;
      const mouthOpen =
        audioAmplitude > 0.02
          ? rawMouth * Math.max(0.85, rt.talkingIntensity)
          : rt.talkingIntensity > 0.01
            ? rawMouth * rt.talkingIntensity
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
