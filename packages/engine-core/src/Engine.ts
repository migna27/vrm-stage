import * as THREE from "three";
import {
  LIGHTING_PRESETS,
  type CameraShot,
  type ControllerMode,
  type DialogueChoice,
  type RenderSettings,
  type SceneDefinition,
  type VRMStageProject
} from "@vrmstage/project-schema";
import { EngineEventBus, type NearbyTriggerInfo, type RenderStats } from "./EventBus.js";
import { ShaderRegistry } from "./shaders/ShaderRegistry.js";
import { SimplePhysicsWorld, type IPhysicsWorld } from "./physics/PhysicsWorld.js";
import { VrmCharacterManager } from "./vrm/VrmCharacterManager.js";
import { LightingAndEffects } from "./scene/LightingAndEffects.js";
import { buildSolidPropColliders, ScenePropManager } from "./scene/ScenePropManager.js";
import {
  CharacterController,
  type VirtualControllerInput
} from "./controllers/CharacterController.js";
import { CameraDirector, type CameraAxisView } from "./camera/CameraDirector.js";
import {
  TransformGizmoController,
  type GizmoMode,
  type GizmoSnapConfig,
  type GizmoSpace,
  type GizmoTarget
} from "./camera/TransformGizmo.js";
import { CinematicPlayer, CinematicRecorder } from "./cinematics/CinematicPlayer.js";
import { DialogueRunner } from "./dialogue/DialogueRunner.js";
import { QuestEventSystem } from "./gameplay/QuestEventSystem.js";
import { BattleSystem } from "./gameplay/BattleSystem.js";
import { NeuralBehaviorRuntime } from "./behavior/NeuralBehaviorRuntime.js";
import { AiBehaviorManager } from "./behavior/FsmRuntime.js";
import { AudioManager } from "./audio/AudioManager.js";
import { SaveGameManager } from "./gameplay/SaveGameManager.js";
import type { SaveSlotData, ScreenFadeMode, SfxPresetId } from "@vrmstage/project-schema";

const RESOLUTION_HEIGHT: Record<RenderSettings["resolution"], number | null> = {
  "720p": 720,
  "1080p": 1080,
  "1440p": 1440,
  native: null
};

const ASPECT_RATIO_VALUE: Record<RenderSettings["aspectRatio"], number | null> = {
  free: null,
  "16:9": 16 / 9,
  "16:10": 16 / 10,
  "21:9": 21 / 9,
  "4:3": 4 / 3
};

/**
 * Main GPU-accelerated VRMStage Engine runtime.
 * Decoupled from React so it runs identically inside the Desktop Editor and the Standalone Player.
 */
export class VRMStageEngine {
  readonly events = new EngineEventBus();
  readonly physics: IPhysicsWorld = new SimplePhysicsWorld();
  readonly shaderRegistry = new ShaderRegistry();
  readonly audio = new AudioManager();
  readonly saves = new SaveGameManager();
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly cameraDirector: CameraDirector;
  readonly gizmo: TransformGizmoController;
  readonly characters: VrmCharacterManager;
  readonly lightingAndEffects: LightingAndEffects;
  readonly props: ScenePropManager;
  readonly controller: CharacterController;
  readonly cinematicPlayer: CinematicPlayer;
  readonly cinematicRecorder = new CinematicRecorder();
  readonly dialogueRunner: DialogueRunner;
  readonly questEvents: QuestEventSystem;
  readonly battle: BattleSystem;
  readonly neuralRuntime: NeuralBehaviorRuntime;
  readonly aiManager: AiBehaviorManager;

  private container: HTMLElement;
  private resizeObserver: ResizeObserver;
  private project: VRMStageProject | null = null;
  private activeScene: SceneDefinition | null = null;
  private aiSimulationActive = false;
  private rafId = 0;
  private lastTime = 0;
  private elapsedSec = 0;
  private fpsFrames = 0;
  private fpsAccum = 0;
  private windScratch = new THREE.Vector3();
  private projScratch = new THREE.Vector3();
  private lastProjectedNearby: { triggerId: string; x: number; y: number; visible: boolean } | null = null;
  private activeVoiceSpeakerId: string | undefined = undefined;
  private disposed = false;
  private onCinematicCompleteCallback: (() => void) | null = null;
  private onBattleCompleteCallback: (() => void) | null = null;
  private notifCounter = 1;
  private desiredGizmoTarget: GizmoTarget = null;
  private showColliderHelpers = true;
  private showTriggerHelpers = true;
  private raycaster = new THREE.Raycaster();
  private pointerDownPos: { x: number; y: number } | null = null;
  private pickingEnabled = false;
  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 || !this.pickingEnabled) return;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };
  private onPointerUp = (e: PointerEvent): void => {
    if (e.button !== 0 || !this.pickingEnabled || !this.pointerDownPos) return;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    this.pointerDownPos = null;
    if (Math.hypot(dx, dy) > 5 || this.gizmo.isDragging()) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    const picked = this.pickObjectAtNdc(ndcX, ndcY);
    if (picked) {
      this.events.emit("objectPicked", picked);
    }
  };
  private onInteractKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.code !== "KeyE") return;
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName?.toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
      return;
    }
    if (this.dialogueRunner.isActive() || this.battle.isActive()) return;
    const hasPlayer = this.characters
      .getAllCharacters()
      .some((c) => c.config.controllerMode === "third_person");
    if (!hasPlayer) return;
    if (this.interactWithNearbyTrigger()) {
      e.preventDefault();
    }
  };

  constructor(container: HTMLElement) {
    this.container = container;
    this.scene = new THREE.Scene();

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.margin = "auto";
    container.innerHTML = "";
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener("pointerdown", this.onPointerDown);
    this.renderer.domElement.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("keydown", this.onInteractKeyDown);

    this.cameraDirector = new CameraDirector(this.renderer.domElement);
    this.gizmo = new TransformGizmoController(
      this.cameraDirector.camera,
      this.renderer.domElement,
      this.scene,
      this.cameraDirector.controls,
      (commit) => {
        if (commit.target.kind === "character") {
          const rt = this.characters.getCharacter(commit.target.characterId);
          if (rt) {
            rt.lastSyncedPosition = [...commit.position];
            rt.lastSyncedRotationYDeg = commit.rotationDeg[1];
            this.controller.syncBodyFromCharacter(
              commit.target.characterId,
              rt.container.position,
              true
            );
          }
        }
        this.events.emit("transformCommitted", commit);
      }
    );
    this.characters = new VrmCharacterManager(this.scene, this.shaderRegistry, (message) => {
      this.events.emit("error", { scope: "VRM", message });
    });
    this.lightingAndEffects = new LightingAndEffects(
      this.scene,
      this.renderer,
      this.cameraDirector.camera,
      (message) => this.events.emit("error", { scope: "Environment", message }),
      (stats) => this.events.emit("environmentStats", stats)
    );
    this.props = new ScenePropManager(this.scene, this.shaderRegistry, (message) => {
      this.events.emit("error", { scope: "Props", message });
    });
    this.controller = new CharacterController();
    this.controller.attachInput();

    this.neuralRuntime = new NeuralBehaviorRuntime({
      onError: (message) => this.events.emit("error", { scope: "Neural", message })
    });

    this.aiManager = new AiBehaviorManager(this.neuralRuntime, {
      onFsmStateChanged: (evt) => {
        this.events.emit("fsmStateChanged", evt);
        this.questEvents.onFsmStateEntered(evt.characterId, evt.stateId);
      },
      onNeuralTelemetry: (evt) => {
        this.events.emit("neuralTelemetry", evt);
      },
      onApplyCharacterState: (characterId, animation, expression) => {
        this.characters.setCharacterAnimation(characterId, animation, expression);
      }
    });

    this.questEvents = new QuestEventSystem({
      onVariablesChanged: (vars) => this.events.emit("variablesChanged", vars),
      onQuestsChanged: (quests) => this.events.emit("questsChanged", quests),
      onInventoryChanged: (inventory) => this.events.emit("inventoryChanged", inventory),
      onEquippedChanged: (equipped) => this.events.emit("equippedItemsChanged", equipped),
      onNearbyTriggerChanged: (nearby) => {
        if (!nearby) {
          this.lastProjectedNearby = null;
          this.events.emit("nearbyTriggerChanged", null);
          return;
        }
        const projected = this.projectNearbyTrigger(nearby);
        if (projected.screenPos) {
          this.lastProjectedNearby = {
            triggerId: projected.triggerId,
            x: projected.screenPos.x,
            y: projected.screenPos.y,
            visible: projected.screenPos.visible
          };
        }
        this.events.emit("nearbyTriggerChanged", projected);
      },
      onNotify: (message, kind) =>
        this.events.emit("gameNotification", {
          id: `notif_${this.notifCounter++}`,
          message,
          kind
        }),
      onStartDialogue: (dialogueId, startNodeId) => this.startDialogue(dialogueId, startNodeId),
      onStartBattle: (encounterId) => {
        this.startBattle(encounterId);
      },
      onPlayCinematic: (cinematicId) => this.playCinematic(cinematicId),
      onSetLight: (preset) => {
        if (!this.activeScene) return;
        const cfg = LIGHTING_PRESETS[preset];
        if (cfg) {
          this.lightingAndEffects.applyLighting({
            ...cfg,
            dynamicLights: this.activeScene.lighting.dynamicLights
          });
        }
      },
      onSetParticles: (preset) => this.lightingAndEffects.setSceneParticles(preset),
      onSetAnim: (characterId, animation, expression) =>
        this.characters.setCharacterAnimation(characterId, animation, expression),
      onSetFsmState: (characterId, stateId) => this.aiManager.forceState(characterId, stateId),
      onPlaySfx: (sfx) => this.audio.playSfx(sfx),
      onSetBgm: (bgm) => this.audio.playBgmPreset(bgm),
      onSetPropState: (propId, state) => {
        if (this.props.setPropState(propId, state)) {
          this.refreshPhysicsColliders();
        }
      },
      onQuickSave: (slotId) => {
        this.captureSaveSnapshot(slotId || "slot_1");
      },
      onChangeScene: (sceneId, fade, startDialogueId) => {
        this.switchScene(sceneId, { fade, startDialogueId });
      },
      onQuestCompleted: () => this.audio.playSfx("quest_complete")
    });

    this.battle = new BattleSystem({
      onStateChanged: (state) => this.events.emit("battleState", state),
      onPlaySfx: (sfx) => this.audio.playSfx(sfx),
      onCameraShake: (intensity) => this.cameraDirector.triggerShake(intensity),
      onFocusEnemy: (characterId) => {
        if (characterId) {
          this.applyCameraShot({ preset: "medium", targetCharacterId: characterId }, 0.55);
        }
      },
      onCharacterAnim: (characterId, animation, expression) => {
        this.characters.setCharacterAnimation(characterId, animation, expression);
      },
      onRunActions: (actions) => this.questEvents.runActions(actions),
      onBattleFinished: () => {
        const cb = this.onBattleCompleteCallback;
        this.onBattleCompleteCallback = null;
        cb?.();
      }
    });

    this.cinematicPlayer = new CinematicPlayer({
      onProgress: (info) => {
        this.events.emit("cinematicProgress", {
          active: true,
          cinematicId: info.cinematicId,
          stepIndex: info.stepIndex,
          totalSteps: info.totalSteps,
          stepLabel: info.stepLabel,
          elapsedSec: info.elapsedSec,
          totalDuration: info.totalDuration
        });
      },
      onStepExecute: (step, index, total) => {
        this.events.emit("cinematicProgress", {
          active: true,
          stepIndex: index,
          totalSteps: total,
          stepLabel: step.label
        });

        if (step.sfx) {
          this.audio.playSfx(step.sfx);
        }
        if (step.bgm) {
          this.audio.playBgmPreset(step.bgm);
        }
        if (step.audioAssetId && this.project) {
          const audioAsset = this.project.assets.find(
            (a) => a.id === step.audioAssetId && a.kind === "audio"
          );
          if (audioAsset) {
            this.audio.playAudioClip(audioAsset.url);
          }
        }

        if (step.type === "animation" && step.characterId) {
          this.characters.setCharacterAnimation(
            step.characterId,
            step.animation ?? "idle",
            step.expression
          );
        } else if (step.type === "camera" && step.camera) {
          const targetChar = step.camera.targetCharacterId
            ? this.characters.getCharacter(step.camera.targetCharacterId)
            : this.characters.getAllCharacters()[0];
          this.cameraDirector.transitionTo(
            step.camera,
            targetChar,
            step.durationSec,
            step.easing ?? "easeInOut"
          );
        } else if (step.type === "effect") {
          if (step.lightPreset && this.activeScene) {
            const preset = LIGHTING_PRESETS[step.lightPreset];
            if (preset) {
              this.lightingAndEffects.applyLighting({
                ...preset,
                dynamicLights: this.activeScene.lighting.dynamicLights
              });
            }
          }
          if (step.sceneParticles) {
            this.lightingAndEffects.setSceneParticles(step.sceneParticles);
          }
          if (step.bloomStrength !== undefined && this.activeScene && this.project) {
            this.lightingAndEffects.applyPostFx(
              { ...this.activeScene.postFx, bloomStrength: step.bloomStrength },
              this.project.renderSettings.quality
            );
          }
          if (step.screenFade) {
            this.events.emit("screenFade", step.screenFade);
          }
          if (step.cameraShake && step.cameraShake > 0) {
            this.cameraDirector.triggerShake(step.cameraShake);
          }
        } else if (step.type === "dialogue") {
          this.events.emit("dialogueState", {
            active: true,
            speakerName: step.speaker ?? "",
            text: step.text ?? "",
            choices: [],
            isCinematicLine: true
          });
        } else if (step.type === "video" && step.videoAssetId && this.project) {
          const videoAsset = this.project.assets.find((a) => a.id === step.videoAssetId);
          if (videoAsset) {
            this.events.emit("videoOverlay", { active: true, url: videoAsset.url });
          }
        }
      },
      onComplete: (cinematicId) => {
        this.events.emit("videoOverlay", { active: false });
        this.events.emit("cinematicProgress", {
          active: false,
          cinematicId,
          stepIndex: 0,
          totalSteps: 0
        });
        if (!this.dialogueRunner.isActive()) {
          this.events.emit("dialogueState", {
            active: false,
            speakerName: "",
            text: "",
            choices: []
          });
        }
        const cb = this.onCinematicCompleteCallback;
        this.onCinematicCompleteCallback = null;
        cb?.();
      },
      onStop: () => {
        this.events.emit("videoOverlay", { active: false });
        this.events.emit("cinematicProgress", {
          active: false,
          stepIndex: 0,
          totalSteps: 0
        });
      }
    });

    this.dialogueRunner = new DialogueRunner({
      onDisplay: (state) => {
        this.events.emit("dialogueState", state);
      },
      onCamera: (node) => {
        const targetChar = node.shot.targetCharacterId
          ? this.characters.getCharacter(node.shot.targetCharacterId)
          : this.characters.getAllCharacters()[0];
        this.cameraDirector.transitionTo(node.shot, targetChar, node.durationSec, node.easing);
      },
      onAnim: (node) => {
        this.characters.setCharacterAnimation(node.characterId, node.animation, node.expression);
      },
      onEffect: (node) => {
        if (node.lightPreset && this.activeScene) {
          const preset = LIGHTING_PRESETS[node.lightPreset];
          if (preset) {
            this.lightingAndEffects.applyLighting({
              ...preset,
              dynamicLights: this.activeScene.lighting.dynamicLights
            });
          }
        }
        if (node.sceneParticles) {
          this.lightingAndEffects.setSceneParticles(node.sceneParticles);
        }
        if (node.screenFade) {
          this.events.emit("screenFade", node.screenFade);
        }
        if (node.cameraShake) {
          this.cameraDirector.triggerShake(node.cameraShake);
        }
      },
      onPlayCinematic: (cinematicId, onDone) => {
        this.playCinematic(cinematicId, onDone);
      },
      onSwitchMode: (node) => {
        this.setControllerMode(node.mode, node.characterId);
      },
      onCheckCondition: (condition) => this.questEvents.checkCondition(condition),
      onMutateVariable: (mutation) => this.questEvents.mutateVariable(mutation),
      onQuestAction: (node) => {
        if (node.action === "start") {
          this.questEvents.startQuest(node.questId);
        } else if (node.action === "complete_objective" && node.objectiveId) {
          this.questEvents.completeObjective(node.questId, node.objectiveId);
        } else if (node.action === "complete") {
          this.questEvents.completeQuest(node.questId);
        }
      },
      onItemAction: (node) => {
        if (node.action === "give") {
          this.questEvents.giveItem(node.itemId, node.quantity ?? 1, true);
        } else {
          this.questEvents.removeItem(node.itemId, node.quantity ?? 1, true);
        }
      },
      onAudio: (node) => {
        if (node.bgm) {
          this.audio.playBgmPreset(node.bgm);
        }
        if (node.sfx) {
          this.audio.playSfx(node.sfx);
        }
        if (node.audioAssetId && this.project) {
          const audioAsset = this.project.assets.find(
            (a) => a.id === node.audioAssetId && a.kind === "audio"
          );
          if (audioAsset) {
            this.audio.playAudioClip(audioAsset.url);
          }
        }
      },
      onChangeScene: (node) => {
        this.switchScene(node.sceneId, {
          fade: node.fade,
          startDialogueId: node.startDialogueId
        });
      },
      onFormatText: (text) => this.questEvents.formatText(text),
      onPropState: (node) => {
        if (this.props.setPropState(node.propId, node.state)) {
          this.refreshPhysicsColliders();
        }
      },
      onPlayVoice: (assetId, speakerId) => {
        this.audio.stopVoiceClip();
        if (!assetId || !this.project) {
          this.activeVoiceSpeakerId = undefined;
          return false;
        }
        const asset = this.project.assets.find((a) => a.id === assetId && a.kind === "audio");
        if (!asset) {
          this.activeVoiceSpeakerId = undefined;
          return false;
        }
        this.activeVoiceSpeakerId = speakerId;
        this.audio.playAudioClip(asset.url);
        return true;
      },
      onStartBattle: (encounterId, onDone) => {
        if (!this.startBattle(encounterId, onDone)) {
          onDone();
        }
      },
      onEnd: (dialogueId) => this.questEvents.onDialogueEnd(dialogueId)
    });

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    this.handleResize();

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  syncProject(project: VRMStageProject, resetCamera = false): void {
    this.project = project;
    this.saves.setProjectKey(project.meta.title || "vrmstage");
    const scene =
      project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0] ?? null;
    this.activeScene = scene;
    if (!scene) return;

    const sceneProps = scene.props ?? [];
    this.props.syncProps(sceneProps, project.assets);
    this.refreshPhysicsColliders();
    this.lightingAndEffects.syncColliderHelpers(
      scene.physics.colliders,
      this.showColliderHelpers
    );
    this.lightingAndEffects.syncTriggerHelpers(scene.triggers ?? [], this.showTriggerHelpers);
    this.characters.syncCharacters(scene.characters, project.assets);
    this.lightingAndEffects.setStagePreset(scene.stagePreset ?? "cyber_plaza");
    this.lightingAndEffects.applyLighting(scene.lighting);
    this.lightingAndEffects.applyPostFx(scene.postFx, project.renderSettings.quality);
    this.lightingAndEffects.setSceneParticles(scene.sceneParticles);
    this.lightingAndEffects.syncEnvironment(
      scene.environmentAssetId,
      project.assets,
      scene.autoOptimizeEnvironment ?? true
    );
    this.audio.configure(scene.audio, project.assets);
    this.questEvents.syncDefinitions(project, false);
    this.aiManager.syncDefinitions(project.stateMachines ?? []);
    this.handleResize();

    if (resetCamera) {
      const targetChar = scene.initialCamera.targetCharacterId
        ? this.characters.getCharacter(scene.initialCamera.targetCharacterId)
        : this.characters.getAllCharacters()[0];
      this.cameraDirector.transitionTo(scene.initialCamera, targetChar, 0);
    }

    if (!this.gizmo.isDragging()) {
      this.refreshGizmoAttachment();
    }
  }

  private refreshPhysicsColliders(): void {
    const scene = this.activeScene;
    if (!scene) return;
    const effectiveProps = this.props.getEffectiveSolidProps(scene.props ?? []);
    const propColliders = buildSolidPropColliders(effectiveProps);
    this.physics.configure(
      propColliders.length > 0
        ? { ...scene.physics, colliders: [...scene.physics.colliders, ...propColliders] }
        : scene.physics
    );
  }

  private projectNearbyTrigger(info: NearbyTriggerInfo): NearbyTriggerInfo {
    const v = this.projScratch;
    let hasWorldPos = false;
    if (info.linkedPropId) {
      const propObj = this.props.getPropObject(info.linkedPropId);
      if (propObj) {
        propObj.getWorldPosition(v);
        hasWorldPos = true;
      }
    }
    if (!hasWorldPos && info.position) {
      v.set(info.position[0], info.position[1], info.position[2]);
      hasWorldPos = true;
    }
    if (!hasWorldPos) return info;

    v.y += 1.45;
    v.project(this.cameraDirector.camera);
    const visible = v.z >= -1 && v.z <= 1 && Math.abs(v.x) <= 1.05 && Math.abs(v.y) <= 1.05;
    const x = Math.min(0.9, Math.max(0.1, v.x * 0.5 + 0.5));
    const y = Math.min(0.84, Math.max(0.14, -v.y * 0.5 + 0.5));
    return {
      ...info,
      screenPos: {
        x: Number(x.toFixed(4)),
        y: Number(y.toFixed(4)),
        visible
      }
    };
  }

  setShowColliderHelpers(visible: boolean): void {
    this.showColliderHelpers = visible;
    this.lightingAndEffects.syncColliderHelpers(
      this.activeScene?.physics.colliders ?? [],
      this.showColliderHelpers
    );
  }

  setShowTriggerHelpers(visible: boolean): void {
    this.showTriggerHelpers = visible;
    this.lightingAndEffects.syncTriggerHelpers(
      this.activeScene?.triggers ?? [],
      this.showTriggerHelpers
    );
  }

  snapCameraToView(view: CameraAxisView): void {
    this.cameraDirector.snapToAxisView(view);
  }

  interactWithNearbyTrigger(): boolean {
    if (!this.activeScene) return false;
    return this.questEvents.interactWithNearbyTrigger(this.activeScene.triggers ?? []);
  }

  useInventoryItem(itemId: string): boolean {
    return this.questEvents.useItem(itemId);
  }

  toggleEquipItem(itemId: string): boolean {
    return this.questEvents.toggleEquipItem(itemId);
  }

  startBattle(encounterId: string, onComplete?: () => void): boolean {
    if (!this.project) return false;
    const encounter = (this.project.battles ?? []).find((b) => b.id === encounterId);
    if (!encounter) {
      this.events.emit("error", {
        scope: "Battle",
        message: `Encuentro '${encounterId}' no encontrado.`
      });
      return false;
    }
    this.gizmo.detach();
    this.onBattleCompleteCallback = onComplete ?? null;
    const allChars = this.characters.getAllCharacters();
    const playerChar =
      allChars.find((c) => c.config.controllerMode === "third_person") ?? allChars[0];
    this.battle.start(encounter, this.questEvents, playerChar?.id);
    return true;
  }

  battleAttack(): void {
    this.battle.playerAttack();
  }

  battleUseSkill(skillId: string): void {
    this.battle.playerUseSkill(skillId);
  }

  battleDefend(): void {
    this.battle.playerDefend();
  }

  battleUseItem(itemId: string): void {
    this.battle.playerUseItem(itemId);
  }

  battleFlee(): void {
    this.battle.playerFlee();
  }

  closeBattle(): void {
    this.battle.closeBattle();
  }

  setGizmoMode(mode: GizmoMode): void {
    this.gizmo.setMode(mode);
  }

  setGizmoSpace(space: GizmoSpace): void {
    this.gizmo.setSpace(space);
  }

  setGizmoSnap(snap: Partial<GizmoSnapConfig>): void {
    this.gizmo.setSnap(snap);
  }

  setGizmoSize(size: number): void {
    this.gizmo.setSize(size);
  }

  setShowGrid(visible: boolean): void {
    this.lightingAndEffects.setShowGrid(visible);
  }

  setShowLightHelpers(visible: boolean): void {
    this.lightingAndEffects.setShowLightHelpers(visible);
  }

  setPickingEnabled(enabled: boolean): void {
    this.pickingEnabled = enabled;
    if (!enabled) this.pointerDownPos = null;
  }

  pickObjectAtNdc(ndcX: number, ndcY: number): GizmoTarget {
    const pickables: THREE.Object3D[] = [
      ...this.lightingAndEffects.getPickableLightHandles(),
      ...this.lightingAndEffects.getPickableColliderHandles(),
      ...this.lightingAndEffects.getPickableTriggerHandles(),
      ...this.props.getPickableHandles()
    ];
    for (const rt of this.characters.getAllCharacters()) {
      rt.container.userData = { pickKind: "character", id: rt.id };
      pickables.push(rt.container);
    }
    if (pickables.length === 0) return null;

    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.cameraDirector.camera);
    const hits = this.raycaster.intersectObjects(pickables, true);
    for (const hit of hits) {
      let cur: THREE.Object3D | null = hit.object;
      while (cur) {
        const pickKind = cur.userData?.pickKind;
        const id = cur.userData?.id;
        if (typeof id === "string") {
          if (pickKind === "light") return { kind: "light", lightId: id };
          if (pickKind === "collider") return { kind: "collider", colliderId: id };
          if (pickKind === "trigger") return { kind: "trigger", triggerId: id };
          if (pickKind === "prop") return { kind: "prop", propId: id };
          if (pickKind === "character") return { kind: "character", characterId: id };
        }
        cur = cur.parent;
      }
    }
    return null;
  }

  captureThumbnailDataUrl(width = 320, height = 180): string | null {
    try {
      if (typeof document === "undefined") return null;
      const src = this.renderer.domElement;
      if (!src.width || !src.height) return null;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      const srcAspect = src.width / src.height;
      const dstAspect = width / height;
      let sx = 0;
      let sy = 0;
      let sw = src.width;
      let sh = src.height;
      if (srcAspect > dstAspect) {
        sw = src.height * dstAspect;
        sx = (src.width - sw) / 2;
      } else {
        sh = src.width / dstAspect;
        sy = (src.height - sh) / 2;
      }
      ctx.drawImage(src, sx, sy, sw, sh, 0, 0, width, height);
      return canvas.toDataURL("image/jpeg", 0.72);
    } catch {
      return null;
    }
  }

  setCameraFov(fov: number): void {
    this.cameraDirector.setFov(fov);
  }

  setCameraSpeed(speed: number): void {
    this.cameraDirector.setNavigationSpeed(speed);
  }

  focusTarget(target: GizmoTarget): boolean {
    if (target?.kind === "light") {
      const obj = this.lightingAndEffects.getLightObject(target.lightId);
      if (obj) {
        const worldPos = new THREE.Vector3();
        obj.getWorldPosition(worldPos);
        this.cameraDirector.focusOnPoint(worldPos, 2.0);
        return true;
      }
    }
    if (target?.kind === "collider") {
      const obj = this.lightingAndEffects.getColliderObject(target.colliderId);
      if (obj) {
        const worldPos = new THREE.Vector3();
        obj.getWorldPosition(worldPos);
        this.cameraDirector.focusOnPoint(worldPos, 2.6);
        return true;
      }
    }
    if (target?.kind === "trigger") {
      const obj = this.lightingAndEffects.getTriggerObject(target.triggerId);
      if (obj) {
        const worldPos = new THREE.Vector3();
        obj.getWorldPosition(worldPos);
        this.cameraDirector.focusOnPoint(worldPos.add(new THREE.Vector3(0, 0.75, 0)), 3.2);
        return true;
      }
    }
    if (target?.kind === "prop") {
      const obj = this.props.getPropObject(target.propId);
      if (obj) {
        const worldPos = new THREE.Vector3();
        obj.getWorldPosition(worldPos);
        this.cameraDirector.focusOnPoint(worldPos.add(new THREE.Vector3(0, 0.6, 0)), 2.6);
        return true;
      }
    }
    if (target?.kind === "attachment") {
      const rt = this.characters.getCharacter(target.characterId);
      const pivot = rt?.attachmentManager.getAttachmentPivot(target.attachmentId);
      if (pivot) {
        const worldPos = new THREE.Vector3();
        pivot.getWorldPosition(worldPos);
        this.cameraDirector.focusOnPoint(worldPos, 1.25);
        return true;
      }
    }
    if (target?.kind === "character") {
      const rt = this.characters.getCharacter(target.characterId);
      if (rt) {
        const point = rt.container.position.clone().add(new THREE.Vector3(0, 1.15, 0));
        this.cameraDirector.focusOnPoint(point, 2.4);
        return true;
      }
    }
    const first = this.characters.getAllCharacters()[0];
    if (first) {
      const point = first.container.position.clone().add(new THREE.Vector3(0, 1.15, 0));
      this.cameraDirector.focusOnPoint(point, 2.4);
      return true;
    }
    this.cameraDirector.focusOnPoint(new THREE.Vector3(0, 1, 0), 3.0);
    return false;
  }

  getRenderStats(): RenderStats {
    return {
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures
    };
  }

  setGizmoTarget(target: GizmoTarget): void {
    this.desiredGizmoTarget = target;
    this.refreshGizmoAttachment();
  }

  clearGizmo(): void {
    this.desiredGizmoTarget = null;
    this.gizmo.detach();
  }

  private refreshGizmoAttachment(): void {
    const target = this.desiredGizmoTarget;
    if (!target) {
      this.gizmo.detach();
      return;
    }
    if (target.kind === "light") {
      const obj = this.lightingAndEffects.getLightObject(target.lightId);
      this.gizmo.attach(target, obj);
      return;
    }
    if (target.kind === "collider") {
      const obj = this.lightingAndEffects.getColliderObject(target.colliderId);
      this.gizmo.attach(target, obj);
      return;
    }
    if (target.kind === "trigger") {
      const obj = this.lightingAndEffects.getTriggerObject(target.triggerId);
      this.gizmo.attach(target, obj);
      return;
    }
    if (target.kind === "prop") {
      const obj = this.props.getPropObject(target.propId);
      this.gizmo.attach(target, obj);
      return;
    }
    const rt = this.characters.getCharacter(target.characterId);
    if (!rt) {
      this.gizmo.detach();
      return;
    }
    const obj =
      target.kind === "character"
        ? rt.container
        : rt.attachmentManager.getAttachmentPivot(target.attachmentId);
    this.gizmo.attach(target, obj);
  }

  setAiSimulationActive(active: boolean): void {
    this.aiSimulationActive = active;
  }

  resetGameplayState(): void {
    if (!this.project) return;
    this.battle.forceStop();
    this.onBattleCompleteCallback = null;
    this.audio.stopVoiceClip();
    this.activeVoiceSpeakerId = undefined;
    this.characters.resetCharactersToConfig();
    this.controller.resetBodies();
    this.props.resetStates();
    this.refreshPhysicsColliders();
    this.lastProjectedNearby = null;
    this.questEvents.resetRuntime(this.project);
    this.aiManager.resetStates();
  }

  triggerEvent(eventId: string): boolean {
    return this.questEvents.triggerEventById(eventId);
  }

  applyCameraShot(shot: CameraShot, durationSec = 0.7): void {
    const targetChar = shot.targetCharacterId
      ? this.characters.getCharacter(shot.targetCharacterId)
      : this.characters.getAllCharacters()[0];
    this.cameraDirector.transitionTo(shot, targetChar, durationSec, "easeInOut");
  }

  captureCameraShot(): CameraShot {
    return this.cameraDirector.captureCurrentShot();
  }

  setControllerMode(mode: ControllerMode, characterId?: string): void {
    const rt = characterId
      ? this.characters.getCharacter(characterId)
      : this.characters.getAllCharacters()[0];
    if (!rt) return;
    if (mode === "third_person") {
      this.gizmo.detach();
      this.controller.syncBodyFromCharacter(rt.id, rt.container.position, true);
    } else {
      this.controller.clearBody(rt.id);
    }
    rt.config.controllerMode = mode;
    this.events.emit("controllerModeChanged", { characterId: rt.id, mode });
  }

  setVirtualControllerInput(input: VirtualControllerInput): void {
    this.controller.setVirtualInput(input);
  }

  setTalking(speakerId: string | undefined, active: boolean): void {
    this.characters.setTalkingIntensity(speakerId, active ? 1 : 0);
  }

  playSfx(sfx: SfxPresetId): void {
    this.audio.playSfx(sfx);
  }

  playVoiceBlip(speakerName?: string): void {
    this.audio.playVoiceBlip(speakerName);
  }

  setAudioMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  isAudioMuted(): boolean {
    return this.audio.isMuted();
  }

  setAudioVolumes(bgmVolume: number, sfxVolume: number): void {
    this.audio.setVolumes(bgmVolume, sfxVolume);
  }

  getAudioState() {
    return this.audio.getState();
  }

  startDialogue(dialogueId?: string, startNodeId?: string): void {
    if (!this.project || !this.activeScene) return;
    const id = dialogueId ?? this.activeScene.activeDialogueId;
    const graph = this.project.dialogues.find((d) => d.id === id) ?? this.project.dialogues[0];
    if (!graph) return;
    this.gizmo.detach();
    this.lightingAndEffects.syncColliderHelpers([], false);
    this.lightingAndEffects.syncTriggerHelpers([], false);
    this.dialogueRunner.start(graph, startNodeId);
  }

  advanceDialogue(): void {
    this.dialogueRunner.next();
  }

  chooseDialogue(choice: DialogueChoice): void {
    this.dialogueRunner.choose(choice);
  }

  stopPlayback(): void {
    this.battle.forceStop();
    this.onBattleCompleteCallback = null;
    this.dialogueRunner.stop();
    this.cinematicPlayer.stop();
    this.audio.stopVoiceClip();
    this.activeVoiceSpeakerId = undefined;
    this.setTalking(undefined, false);
    this.events.emit("screenFade", "none");
  }

  switchScene(
    sceneId: string,
    opts?: { fade?: ScreenFadeMode; startDialogueId?: string; autoStartDialogue?: boolean }
  ): boolean {
    if (!this.project) return false;
    const target = this.project.scenes.find((s) => s.id === sceneId);
    if (!target) {
      this.events.emit("error", {
        scope: "Scene",
        message: `Escena '${sceneId}' no encontrada.`
      });
      return false;
    }

    this.battle.forceStop();
    this.onBattleCompleteCallback = null;
    if (opts?.fade && opts.fade !== "none") {
      this.events.emit("screenFade", opts.fade);
    }

    this.project = { ...this.project, activeSceneId: target.id };
    this.controller.resetBodies();
    this.syncProject(this.project, true);
    this.events.emit("activeSceneChanged", { sceneId: target.id, sceneName: target.name });

    if (opts?.fade === "fade_black" || opts?.fade === "fade_white") {
      setTimeout(() => {
        if (!this.disposed) this.events.emit("screenFade", "fade_in");
      }, 220);
    }

    if (opts?.startDialogueId) {
      this.startDialogue(opts.startDialogueId);
    } else if (opts?.autoStartDialogue) {
      this.startDialogue(target.activeDialogueId);
    }
    return true;
  }

  captureSaveSnapshot(slotId: string): SaveSlotData | null {
    if (!this.project || !this.activeScene) return null;
    const pos = this.dialogueRunner.getPosition();
    const { variables, quests, inventory, equippedItems } = this.questEvents.exportState();
    const characterStates = this.characters.getAllCharacters().map((rt) => ({
      id: rt.id,
      position: [
        Number(rt.container.position.x.toFixed(3)),
        Number(rt.container.position.y.toFixed(3)),
        Number(rt.container.position.z.toFixed(3))
      ] as [number, number, number],
      rotationYDeg: Math.round(THREE.MathUtils.radToDeg(rt.container.rotation.y)),
      animation: rt.config.animation,
      expression: rt.config.expression,
      controllerMode: rt.config.controllerMode
    }));

    const snapshot: SaveSlotData = {
      slotId,
      projectTitle: this.project.meta.title,
      savedAt: new Date().toISOString(),
      sceneId: this.activeScene.id,
      sceneName: this.activeScene.name,
      dialogueId: this.dialogueRunner.isActive() ? pos.dialogueId : undefined,
      dialogueNodeIndex: this.dialogueRunner.isActive() ? pos.nodeIndex : undefined,
      variables,
      quests,
      inventory,
      equippedItems,
      propStates: this.props.exportStates(),
      characterStates
    };
    return this.saves.save(slotId, snapshot);
  }

  restoreSaveSnapshot(save: SaveSlotData): boolean {
    if (!this.project) return false;
    if (this.activeScene?.id !== save.sceneId) {
      this.switchScene(save.sceneId, { fade: "fade_black" });
    }
    this.props.importStates(save.propStates);
    this.refreshPhysicsColliders();
    this.questEvents.importState({
      variables: save.variables,
      quests: save.quests,
      inventory: save.inventory,
      equippedItems: save.equippedItems
    });
    this.controller.resetBodies();

    for (const savedChar of save.characterStates ?? []) {
      const rt = this.characters.getCharacter(savedChar.id);
      if (!rt) continue;
      rt.container.position.set(savedChar.position[0], savedChar.position[1], savedChar.position[2]);
      rt.container.rotation.y = THREE.MathUtils.degToRad(savedChar.rotationYDeg);
      rt.config.position = [...savedChar.position];
      rt.config.rotationYDeg = savedChar.rotationYDeg;
      rt.config.controllerMode = savedChar.controllerMode;
      if (savedChar.controllerMode === "third_person") {
        this.controller.syncBodyFromCharacter(savedChar.id, rt.container.position, true);
      }
      this.characters.setCharacterAnimation(savedChar.id, savedChar.animation, savedChar.expression);
      this.events.emit("controllerModeChanged", {
        characterId: savedChar.id,
        mode: savedChar.controllerMode
      });
    }

    if (save.dialogueId) {
      const graph = this.project.dialogues.find((d) => d.id === save.dialogueId);
      if (graph) {
        this.gizmo.detach();
        this.dialogueRunner.startAtIndex(graph, save.dialogueNodeIndex ?? 0);
      }
    } else {
      this.dialogueRunner.stop();
    }

    this.events.emit("gameNotification", {
      id: `notif_${this.notifCounter++}`,
      message: `Partida cargada (${save.slotId})`,
      kind: "info"
    });
    return true;
  }

  playCinematic(cinematicId: string, onComplete?: () => void, startStepIndex = 0): void {
    if (!this.project) return;
    const chain = this.project.cinematics.find((c) => c.id === cinematicId);
    if (!chain) {
      this.events.emit("error", {
        scope: "Cinematic",
        message: `Cinemática '${cinematicId}' no encontrada.`
      });
      onComplete?.();
      return;
    }
    this.onCinematicCompleteCallback = onComplete ?? null;
    this.cinematicPlayer.playFromStep(chain, startStepIndex);
  }

  async recordCinematicToWebM(cinematicId: string): Promise<Blob> {
    this.cinematicRecorder.start(this.renderer.domElement, 60);
    return new Promise<Blob>((resolve, reject) => {
      this.playCinematic(cinematicId, () => {
        this.cinematicRecorder.stop().then(resolve).catch(reject);
      });
    });
  }

  private handleResize(): void {
    const availW = Math.max(320, this.container.clientWidth || 1280);
    const availH = Math.max(200, this.container.clientHeight || 720);

    const settings = this.project?.renderSettings;
    const targetAspect = settings ? ASPECT_RATIO_VALUE[settings.aspectRatio] : null;

    let cssW = availW;
    let cssH = availH;
    if (targetAspect) {
      if (availW / availH > targetAspect) {
        cssH = availH;
        cssW = Math.round(availH * targetAspect);
      } else {
        cssW = availW;
        cssH = Math.round(availW / targetAspect);
      }
    }

    const resHeightCap = settings ? RESOLUTION_HEIGHT[settings.resolution] : null;
    const qualityRatio =
      settings?.quality === "low" ? 0.85 : settings?.quality === "medium" ? 1.25 : 2;
    const maxDpr = Math.min(window.devicePixelRatio || 1, settings?.maxPixelRatio ?? 2, qualityRatio);
    let pixelRatio = maxDpr;
    if (resHeightCap && cssH * pixelRatio > resHeightCap) {
      pixelRatio = Math.max(0.5, resHeightCap / cssH);
    }

    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(cssW, cssH, true);
    this.cameraDirector.setAspect(cssW / cssH);
    this.lightingAndEffects.resize(cssW, cssH);
  }

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, Math.max(0.0001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsedSec += dt;

    // FPS telemetry
    this.fpsFrames++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.5) {
      this.events.emit("fps", Math.round(this.fpsFrames / this.fpsAccum));
      this.events.emit("renderStats", this.getRenderStats());
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    const wind = this.physics.sampleWind(this.elapsedSec, this.windScratch);
    const allChars = this.characters.getAllCharacters();
    const playerChar = allChars.find((c) => c.config.controllerMode === "third_person");
    const dialogueActive = this.dialogueRunner.isActive();
    const battleActive = this.battle.isActive();

    if (!dialogueActive && !battleActive) {
      this.controller.update(playerChar, this.cameraDirector.camera, this.physics, dt);
      if (playerChar) {
        this.cameraDirector.followThirdPerson(playerChar, dt);
      }
    }

    const shouldRunAi =
      this.aiSimulationActive || dialogueActive || battleActive || Boolean(playerChar);
    if (shouldRunAi && this.project) {
      this.aiManager.update({
        dt,
        elapsedSec: this.elapsedSec,
        characters: allChars,
        neuralConfigs: this.project.neuralBehaviors ?? [],
        assets: this.project.assets,
        variables: this.questEvents.getVariables(),
        isNightLighting: this.lightingAndEffects.isNightLighting(),
        physics: this.physics
      });
      this.questEvents.updateProximity(allChars);
      if (this.activeScene && !battleActive) {
        this.questEvents.updateSceneTriggers(
          this.activeScene.triggers ?? [],
          playerChar,
          dialogueActive
        );
      }
    }

    this.cinematicPlayer.update(dt);
    this.shaderRegistry.update(dt);
    if (this.activeVoiceSpeakerId && !this.audio.isVoiceClipPlaying()) {
      this.activeVoiceSpeakerId = undefined;
    }
    this.characters.update(
      dt,
      this.elapsedSec,
      wind,
      this.cameraDirector.camera,
      this.audio.getVoiceAmplitude(),
      this.activeVoiceSpeakerId
    );
    this.lightingAndEffects.update(dt, wind);
    this.props.update(this.elapsedSec, dt);
    this.cameraDirector.update(dt);

    if (!dialogueActive && !battleActive) {
      const activeNearby = this.questEvents.getActiveNearbyTrigger();
      if (activeNearby) {
        const projected = this.projectNearbyTrigger(activeNearby);
        const sp = projected.screenPos;
        const prev = this.lastProjectedNearby;
        if (
          sp &&
          (!prev ||
            prev.triggerId !== projected.triggerId ||
            prev.visible !== sp.visible ||
            Math.abs(prev.x - sp.x) >= 0.005 ||
            Math.abs(prev.y - sp.y) >= 0.005)
        ) {
          this.lastProjectedNearby = {
            triggerId: projected.triggerId,
            x: sp.x,
            y: sp.y,
            visible: sp.visible
          };
          this.events.emit("nearbyTriggerChanged", projected);
        }
      }
    }

    this.lightingAndEffects.render();
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener("pointerdown", this.onPointerDown);
    this.renderer.domElement.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("keydown", this.onInteractKeyDown);
    this.controller.detachInput();
    this.audio.dispose();
    this.neuralRuntime.dispose();
    this.props.dispose();
    this.characters.dispose();
    this.lightingAndEffects.dispose();
    this.gizmo.dispose();
    this.cameraDirector.dispose();
    this.shaderRegistry.dispose();
    this.events.clear();
    this.renderer.dispose();
  }
}
