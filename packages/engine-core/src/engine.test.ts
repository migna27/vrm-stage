import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import {
  createDefaultNeuralBehavior,
  createFsmFromPreset,
  createSampleProject,
  TINY_MLP_PRESETS
} from "@vrmstage/project-schema";
import { DialogueRunner } from "./dialogue/DialogueRunner.js";
import { AudioManager } from "./audio/AudioManager.js";
import { CinematicPlayer, computeCinematicTimeline } from "./cinematics/CinematicPlayer.js";
import { AccessorySpringSolver, SimplePhysicsWorld } from "./physics/PhysicsWorld.js";
import { QuestEventSystem } from "./gameplay/QuestEventSystem.js";
import { SaveGameManager } from "./gameplay/SaveGameManager.js";
import {
  buildSensoryInputVector,
  NeuralBehaviorRuntime,
  runTinyMlpForward
} from "./behavior/NeuralBehaviorRuntime.js";
import { AiBehaviorManager, FsmController } from "./behavior/FsmRuntime.js";
import { CharacterController } from "./controllers/CharacterController.js";
import { CameraDirector } from "./camera/CameraDirector.js";
import { TransformGizmoController } from "./camera/TransformGizmo.js";
import { ShaderRegistry } from "./shaders/ShaderRegistry.js";
import {
  VrmCharacterManager,
  type LoadedCharacterRuntime
} from "./vrm/VrmCharacterManager.js";
import { buildSolidPropColliders, ScenePropManager } from "./scene/ScenePropManager.js";

describe("@vrmstage/engine-core", () => {
  it("runs dialogue sequences, handles choices, and tracks backlog", () => {
    const project = createSampleProject();
    const displays: string[] = [];
    const modes: string[] = [];
    const effects: string[] = [];

    const runner = new DialogueRunner({
      onDisplay: (state) => {
        if (state.active) displays.push(state.text);
      },
      onCamera: vi.fn(),
      onAnim: vi.fn(),
      onEffect: (node) => {
        if (node.lightPreset) effects.push(node.lightPreset);
      },
      onPlayCinematic: (_id, done) => done(),
      onSwitchMode: (node) => modes.push(node.mode)
    });

    runner.start(project.dialogues[0]);
    expect(displays).toHaveLength(1);
    expect(displays[0]).toContain("Bienvenido a VRMStage");

    runner.next();
    expect(displays).toHaveLength(2);

    // Advance into choice node
    runner.next();
    expect(displays).toHaveLength(3);

    // Pick option 3 -> jumps to neon_path
    const choiceNode = project.dialogues[0].nodes.find((n) => n.type === "choice");
    expect(choiceNode?.type).toBe("choice");
    if (choiceNode?.type === "choice") {
      runner.choose(choiceNode.choices[2]);
    }
    expect(effects).toContain("neon_night");
    expect(runner.getBacklog().length).toBeGreaterThanOrEqual(3);
  });

  it("chains cinematic steps sequentially and fires parallel steps together", () => {
    const project = createSampleProject();
    const executed: string[] = [];
    let completedId: string | null = null;

    const player = new CinematicPlayer({
      onStepExecute: (step) => executed.push(step.id),
      onComplete: (id) => {
        completedId = id;
      }
    });

    player.play(project.cinematics[0]);
    expect(executed).toEqual(["step_1"]);

    for (let i = 0; i < 40; i++) {
      player.update(0.5);
    }

    expect(executed).toEqual(["step_1", "step_2", "step_3", "step_4", "step_5", "step_6"]);
    expect(completedId).toBe("cine_showcase");
    expect(player.isPlaying()).toBe(false);
  });

  it("simulates gravity, stage bounds, and spring accessory physics", () => {
    const world = new SimplePhysicsWorld();
    const body = {
      position: new THREE.Vector3(20, 2, 0),
      velocity: new THREE.Vector3(0, 0, 0),
      grounded: false,
      radius: 0.35
    };
    for (let i = 0; i < 60; i++) {
      world.stepCharacter(body, 1 / 60);
    }
    expect(body.grounded).toBe(true);
    expect(body.position.y).toBe(0);
    expect(body.position.x).toBeLessThanOrEqual(12);

    const solver = new AccessorySpringSolver();
    const pivot = new THREE.Group();
    const base = new THREE.Euler(0, 0, 0);
    const wind = new THREE.Vector3(1.5, 0, 0.5);
    solver.step(
      pivot,
      base,
      { enabled: true, stiffness: 12, damping: 3, gravityScale: 0.5, windScale: 1, maxAngleDeg: 35 },
      wind,
      0.016
    );
    expect(Math.abs(pivot.rotation.x) + Math.abs(pivot.rotation.z)).toBeGreaterThan(0);
  });

  it("evaluates QuestEventSystem variables, auto-completing objectives, rewards, and proximity events", () => {
    const project = createSampleProject();
    const notifications: string[] = [];
    const proxTriggered: string[] = [];

    project.events?.push({
      id: "ev_prox",
      name: "Saludo por Proximidad",
      enabled: true,
      once: true,
      trigger: { type: "on_proximity", characterId: "hana", targetCharacterId: "sora", radius: 2.0 },
      conditions: [],
      actions: [{ type: "notify", message: "PROX_HIT" }]
    });

    const system = new QuestEventSystem({
      onVariablesChanged: vi.fn(),
      onQuestsChanged: vi.fn(),
      onNotify: (msg) => {
        notifications.push(msg);
        if (msg === "PROX_HIT") proxTriggered.push(msg);
      },
      onStartDialogue: vi.fn(),
      onPlayCinematic: vi.fn(),
      onSetLight: vi.fn(),
      onSetParticles: vi.fn(),
      onSetAnim: vi.fn(),
      onSetFsmState: vi.fn()
    });

    system.resetRuntime(project);
    expect(system.getVariables().afinidad).toBe(1);

    // Complete talk objective, then set visitado_neon=true (auto-completes bound objective + quest reward)
    system.completeObjective("quest_explore", "obj_talk");
    system.mutateVariable({ variable: "visitado_neon", op: "set", value: true });

    const quest = system.getQuests().find((q) => q.id === "quest_explore");
    expect(quest?.status).toBe("completed");
    expect(system.getVariables().afinidad).toBe(3); // 1 + 2 reward
    expect(notifications).toContain("¡Ambiente Noche Neón desbloqueado!");

    // Test proximity trigger
    const c1 = new THREE.Group();
    c1.position.set(0, 0, 0);
    const c2 = new THREE.Group();
    c2.position.set(1.2, 0, 0);
    system.updateProximity([
      { id: "hana", container: c1 } as unknown as LoadedCharacterRuntime,
      { id: "sora", container: c2 } as unknown as LoadedCharacterRuntime
    ]);
    expect(proxTriggered).toEqual(["PROX_HIT"]);
  });

  it("runs DialogueRunner set_var, branch, quest, and conditional choice filtering", () => {
    const vars = new Map<string, string | number | boolean>([["clave", false]]);
    const questCalls: string[] = [];
    const seenTexts: string[] = [];

    const runner = new DialogueRunner({
      onDisplay: (s) => {
        if (s.active) seenTexts.push(s.text);
        if (s.choices.length > 0) {
          // Only unconditional choice should be visible while clave === true (set by set_var node)
          expect(s.choices).toHaveLength(1);
          expect(s.choices[0].label).toBe("Público");
        }
      },
      onCamera: vi.fn(),
      onAnim: vi.fn(),
      onEffect: vi.fn(),
      onPlayCinematic: vi.fn(),
      onSwitchMode: vi.fn(),
      onCheckCondition: (c) => vars.get(c.variable) === c.value,
      onMutateVariable: (m) => vars.set(m.variable, m.value),
      onQuestAction: (n) => questCalls.push(`${n.action}:${n.questId}`)
    });

    runner.start({
      id: "test_p2",
      name: "Test",
      nodes: [
        { id: "q1", type: "quest", action: "start", questId: "q_main" },
        { id: "v1", type: "set_var", variable: "clave", op: "set", value: true },
        {
          id: "b1",
          type: "branch",
          condition: { variable: "clave", op: "==", value: true },
          trueNodeId: "yes",
          falseNodeId: "no"
        },
        { id: "no", type: "say", speakerName: "Hana", text: "NO" },
        { id: "yes", type: "say", speakerName: "Hana", text: "SI" },
        {
          id: "ch",
          type: "choice",
          choices: [
            { id: "c1", label: "Público" },
            { id: "c2", label: "Secreto", condition: { variable: "clave", op: "==", value: false } }
          ]
        }
      ]
    });

    expect(questCalls).toEqual(["start:q_main"]);
    expect(seenTexts[0]).toBe("SI");
    runner.next();
  });

  it("evaluates Tiny MLP softmax outputs and supports mocked ONNX runtime sessions", async () => {
    const farInputs = buildSensoryInputVector({
      distanceToPlayer: 7.0,
      playerSpeed: 0,
      isNightLighting: false,
      elapsedSec: 0,
      affinity: 5
    });
    const closeInputs = buildSensoryInputVector({
      distanceToPlayer: 0.8,
      playerSpeed: 0,
      isNightLighting: false,
      elapsedSec: 0,
      affinity: 5
    });

    const farOut = runTinyMlpForward(farInputs, TINY_MLP_PRESETS.curious_companion);
    const closeOut = runTinyMlpForward(closeInputs, TINY_MLP_PRESETS.curious_companion);

    expect(farOut.probs.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
    expect(closeOut.probs.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
    expect(farOut.actionIndex).not.toBe(closeOut.actionIndex);

    // Test mocked ONNX InferenceSession path
    const runtime = new NeuralBehaviorRuntime({
      sessionFactory: async () => ({
        session: {
          inputNames: ["input"],
          outputNames: ["logits"],
          run: async () => ({
            logits: { data: new Float32Array([0.1, 0.2, 4.5, 0.0]) }
          })
        },
        createTensor: (data, dims) => ({ data, dims })
      })
    });

    const cfg = createDefaultNeuralBehavior("sora");
    cfg.backend = "onnx_asset";
    cfg.onnxAssetId = "mock_onnx";

    const res = await runtime.evaluate(cfg, farInputs, [
      { id: "mock_onnx", name: "mock.onnx", kind: "onnx", url: "blob:mock", addedAt: "" }
    ]);
    expect(res.backend).toBe("onnx_asset");
    expect(res.chosenIndex).toBe(2);
    expect(res.chosenAction).toBe("wave");
  });

  it("transitions FsmController states on distance and timer triggers", () => {
    const fsmDef = createFsmFromPreset("friendly_npc", "sora");
    const ctrl = new FsmController(fsmDef);
    const transitions: string[] = [];

    const ctx = {
      characterId: "sora",
      position: [0, 0, 0] as [number, number, number],
      playerPosition: [1.5, 0, 0] as [number, number, number],
      moveTo: vi.fn(),
      playAnimation: vi.fn(),
      setExpression: vi.fn(),
      onStateChanged: (evt: { stateId: string }) => transitions.push(evt.stateId)
    };

    ctrl.update(0.1, ctx);
    expect(ctrl.currentStateId).toBe("greet");

    ctrl.update(2.5, ctx);
    expect(ctrl.currentStateId).toBe("chat");

    ctx.playerPosition = [6.0, 0, 0];
    ctrl.update(0.1, ctx);
    expect(ctrl.currentStateId).toBe("idle");
    expect(transitions).toEqual(["greet", "chat", "idle"]);
  });

  it("handles AudioManager headlessly and fires DialogueRunner onAudio", () => {
    const audio = new AudioManager();
    audio.configure({
      bgmPreset: "anime_chill",
      bgmVolume: 1.5,
      sfxVolume: -0.2,
      voiceBlipEnabled: true,
      muted: false
    });
    expect(audio.getState().bgmVolume).toBe(1);
    expect(audio.getState().sfxVolume).toBe(0);
    expect(audio.getState().bgmPreset).toBe("anime_chill");

    audio.setMuted(true);
    expect(audio.isMuted()).toBe(true);
    expect(() => audio.playSfx("chime")).not.toThrow();
    expect(() => audio.playVoiceBlip("Hana")).not.toThrow();
    audio.dispose();

    const audioNodes: string[] = [];
    const runner = new DialogueRunner({
      onDisplay: vi.fn(),
      onCamera: vi.fn(),
      onAnim: vi.fn(),
      onEffect: vi.fn(),
      onPlayCinematic: vi.fn(),
      onSwitchMode: vi.fn(),
      onAudio: (node) => {
        if (node.bgm) audioNodes.push(`bgm:${node.bgm}`);
        if (node.sfx) audioNodes.push(`sfx:${node.sfx}`);
      }
    });

    runner.start({
      id: "audio_test",
      name: "Audio Test",
      nodes: [
        { id: "a1", type: "audio", bgm: "cyber_pulse" },
        { id: "a2", type: "audio", sfx: "confirm" }
      ]
    });
    expect(audioNodes).toEqual(["bgm:cyber_pulse", "sfx:confirm"]);
  });

  it("supports SaveGameManager CRUD with headless memory fallback", () => {
    const store = new Map<string, string>();
    const saves = new SaveGameManager({
      projectKey: "Mi Proyecto!",
      storage: {
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => {
          store.set(k, v);
        },
        removeItem: (k) => {
          store.delete(k);
        }
      }
    });

    expect(saves.hasAnySave()).toBe(false);
    saves.save("slot_1", {
      slotId: "slot_1",
      projectTitle: "Mi Proyecto!",
      savedAt: "2026-12-28T00:00:00.000Z",
      sceneId: "scene_1",
      sceneName: "Escena 1",
      dialogueId: "main_story",
      dialogueNodeIndex: 2,
      variables: { afinidad: 5 },
      quests: [],
      characterStates: []
    });

    expect(saves.hasAnySave()).toBe(true);
    expect(saves.load("slot_1")?.variables.afinidad).toBe(5);
    expect(saves.listSlots()).toHaveLength(4);
    expect(saves.listSlots()[0].data?.sceneId).toBe("scene_1");
    expect(saves.listSlots()[1].data).toBeNull();

    saves.delete("slot_1");
    expect(saves.load("slot_1")).toBeNull();
    expect(saves.hasAnySave()).toBe(false);
  });

  it("supports DialogueRunner.startAtIndex, scene transition nodes, and QuestEventSystem state serialization", () => {
    const seen: string[] = [];
    const sceneCalls: string[] = [];

    const runner = new DialogueRunner({
      onDisplay: (s) => {
        if (s.active) seen.push(s.text);
      },
      onCamera: vi.fn(),
      onAnim: vi.fn(),
      onEffect: vi.fn(),
      onPlayCinematic: vi.fn(),
      onSwitchMode: vi.fn(),
      onChangeScene: (node) => sceneCalls.push(`${node.sceneId}:${node.fade ?? "none"}`)
    });

    runner.startAtIndex(
      {
        id: "resume_dlg",
        name: "Resume",
        nodes: [
          { id: "n0", type: "say", speakerName: "Hana", text: "Uno" },
          { id: "n1", type: "say", speakerName: "Hana", text: "Dos" },
          { id: "n2", type: "scene", sceneId: "scene_2", fade: "fade_black" }
        ]
      },
      1
    );
    expect(seen).toEqual(["Dos"]);
    expect(runner.getPosition()).toEqual({ dialogueId: "resume_dlg", nodeIndex: 1 });
    runner.next();
    expect(sceneCalls).toEqual(["scene_2:fade_black"]);
    expect(runner.isActive()).toBe(false);

    const questSceneCalls: string[] = [];
    const sys = new QuestEventSystem({
      onVariablesChanged: vi.fn(),
      onQuestsChanged: vi.fn(),
      onNotify: vi.fn(),
      onStartDialogue: vi.fn(),
      onPlayCinematic: vi.fn(),
      onSetLight: vi.fn(),
      onSetParticles: vi.fn(),
      onSetAnim: vi.fn(),
      onSetFsmState: vi.fn(),
      onChangeScene: (sid, fade) => questSceneCalls.push(`${sid}:${fade ?? "none"}`)
    });

    const project = createSampleProject();
    project.events?.push({
      id: "ev_switch",
      name: "Switch",
      enabled: true,
      trigger: { type: "manual" },
      conditions: [],
      actions: [{ type: "change_scene", sceneId: "scene_alt", fade: "fade_white" }]
    });
    sys.resetRuntime(project);
    sys.mutateVariable({ variable: "afinidad", op: "set", value: 9 });
    const exported = sys.exportState();

    sys.triggerEventById("ev_switch");
    expect(questSceneCalls).toEqual(["scene_alt:fade_white"]);

    sys.mutateVariable({ variable: "afinidad", op: "set", value: 0 });
    expect(sys.getVariables().afinidad).toBe(0);
    sys.importState(exported);
    expect(sys.getVariables().afinidad).toBe(9);
  });

  it("supports CharacterController.setVirtualInput and AudioManager.getVoiceAmplitude", () => {
    const audio = new AudioManager();
    audio.configure({
      bgmPreset: "none",
      bgmVolume: 0.5,
      sfxVolume: 0.8,
      voiceBlipEnabled: true,
      muted: false
    });
    expect(audio.getVoiceAmplitude()).toBe(0);
    audio.playVoiceBlip("Hana");
    expect(audio.getVoiceAmplitude()).toBeGreaterThan(0.3);
    audio.setMuted(true);
    expect(audio.getVoiceAmplitude()).toBe(0);
    audio.dispose();

    const controller = new CharacterController();
    const physics = new SimplePhysicsWorld();
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 1.5, 4);
    camera.lookAt(0, 1.2, 0);

    const container = new THREE.Group();
    const runtime = {
      id: "player",
      container,
      config: {
        controllerMode: "third_person",
        animation: "idle"
      }
    } as unknown as LoadedCharacterRuntime;

    controller.setVirtualInput({ moveX: 0, moveY: 1, run: true, jump: true });
    controller.update(runtime, camera, physics, 1 / 60);
    expect(container.position.z).toBeLessThan(0);
    expect(container.position.y).toBeGreaterThan(0);
    expect(runtime.config.animation).toBe("run");

    controller.setVirtualInput({ moveX: 0, moveY: 0, run: false, jump: false });
    controller.update(runtime, camera, physics, 1 / 60);
    expect(runtime.config.animation).toBe("idle");
  });

  it("matches sphere collider diameter, checks vertical clearance, and clamps stageRadius after colliders", () => {
    const world = new SimplePhysicsWorld();
    world.configure({
      gravity: 0,
      wind: [0, 0, 0],
      windTurbulence: 0,
      groundY: 0,
      stageRadius: 12,
      colliders: [
        {
          id: "sphere_1",
          name: "Sphere",
          shape: "sphere",
          position: [0, 0.6, 2],
          size: [1.2, 1.2, 1.2]
        },
        {
          id: "box_low",
          name: "Low Box",
          shape: "box",
          position: [5, 0.5, 0],
          size: [1.5, 1.0, 1.5]
        }
      ]
    });

    // Sphere diameter 1.2 => radius 0.6; with body.radius 0.35 => minDist = 0.95 (not 1.55)
    const sphereBody = {
      position: new THREE.Vector3(0, 0, 2.3),
      velocity: new THREE.Vector3(),
      grounded: true,
      radius: 0.35
    };
    world.stepCharacter(sphereBody, 1 / 60);
    expect(sphereBody.position.z).toBeCloseTo(2.95, 4);

    // Dead-center sphere overlap resolves cleanly to +z
    const centerBody = {
      position: new THREE.Vector3(0, 0, 2),
      velocity: new THREE.Vector3(),
      grounded: true,
      radius: 0.35
    };
    world.stepCharacter(centerBody, 1 / 60);
    expect(centerBody.position.z).toBeCloseTo(2.95, 4);

    // Jumping over low box (top at y = 1.0) at y = 1.1 passes horizontally without push-out
    const jumpingBody = {
      position: new THREE.Vector3(5, 1.1, 0),
      velocity: new THREE.Vector3(),
      grounded: false,
      radius: 0.35
    };
    world.stepCharacter(jumpingBody, 1 / 60);
    expect(jumpingBody.position.x).toBeCloseTo(5, 4);
    expect(jumpingBody.position.z).toBeCloseTo(0, 4);

    // Standing at y = 0 collides with low box
    const standingBody = {
      position: new THREE.Vector3(5.2, 0, 0),
      velocity: new THREE.Vector3(),
      grounded: true,
      radius: 0.35
    };
    world.stepCharacter(standingBody, 1 / 60);
    expect(standingBody.position.x).toBeGreaterThan(5.9);

    // Collider near stage edge cannot push character beyond stageRadius - body.radius
    world.configure({
      gravity: 0,
      wind: [0, 0, 0],
      windTurbulence: 0,
      groundY: 0,
      stageRadius: 4,
      colliders: [
        {
          id: "rim_box",
          name: "Rim Box",
          shape: "box",
          position: [0, 0.5, 3.8],
          size: [1.0, 2.0, 1.0]
        }
      ]
    });
    const rimBody = {
      position: new THREE.Vector3(0, 0, 3.6),
      velocity: new THREE.Vector3(),
      grounded: true,
      radius: 0.35
    };
    world.stepCharacter(rimBody, 1 / 60);
    expect(Math.hypot(rimBody.position.x, rimBody.position.z)).toBeLessThanOrEqual(3.65 + 1e-4);
  });

  it("synchronizes and resets CharacterController physics bodies after teleports", () => {
    const controller = new CharacterController();
    const physics = new SimplePhysicsWorld();
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 1.5, 4);
    camera.lookAt(0, 1.2, 0);

    const container = new THREE.Group();
    const runtime = {
      id: "player",
      container,
      config: { controllerMode: "third_person", animation: "idle" }
    } as unknown as LoadedCharacterRuntime;

    controller.setVirtualInput({ moveX: 0, moveY: 1, run: true, jump: false });
    controller.update(runtime, camera, physics, 1 / 60);
    expect(container.position.z).toBeLessThan(0);

    // Teleport + syncBodyFromCharacter keeps the new origin
    container.position.set(5, 0, 5);
    controller.syncBodyFromCharacter("player", container.position, true);
    controller.setVirtualInput({ moveX: 0, moveY: 0, run: false, jump: false });
    controller.update(runtime, camera, physics, 1 / 60);
    expect(container.position.x).toBeCloseTo(5, 4);
    expect(container.position.z).toBeCloseTo(5, 4);

    // Teleport + resetBodies clears cached body state
    container.position.set(-3, 0, -2);
    controller.resetBodies();
    controller.update(runtime, camera, physics, 1 / 60);
    expect(container.position.x).toBeCloseTo(-3, 4);
    expect(container.position.z).toBeCloseTo(-2, 4);
  });

  it("isolates authored character configs, normalizes expressions, stops VRMA clips, and resets cleanly", () => {
    const project = createSampleProject();
    const scene = new THREE.Scene();
    const shaderRegistry = new ShaderRegistry();
    const manager = new VrmCharacterManager(scene, shaderRegistry);

    const hanaInput = project.scenes[0].characters[0];
    hanaInput.expression = "happy";
    hanaInput.expressionWeights = { happy: 0.45, customWink: 0.3 };
    const soraInput = project.scenes[0].characters[1];

    manager.syncCharacters([hanaInput, soraInput], project.assets);
    const hanaRt = manager.getCharacter("hana")!;
    const soraRt = manager.getCharacter("sora")!;
    expect(hanaRt).toBeDefined();
    expect(soraRt).toBeDefined();

    // Runtime mutations must not leak back into caller's CharacterInstance object
    hanaRt.config.position[0] = 99;
    hanaRt.config.expressionWeights.happy = 0.99;
    hanaRt.config.animation = "run";
    expect(hanaInput.position[0]).toBeCloseTo(0.35, 4);
    expect(hanaInput.expressionWeights.happy).toBe(0.45);
    expect(hanaInput.animation).toBe("idle");

    // Re-sync clean authored data, then change animation/expression
    manager.syncCharacters([hanaInput, soraInput], project.assets);
    manager.setCharacterAnimation("hana", "talk", "surprised");
    expect(hanaRt.demoRig?.getExpression()).toBe("surprised");
    expect(hanaRt.config.expressionWeights.surprised).toBe(0.9);
    expect(hanaRt.config.expressionWeights.happy).toBeUndefined();
    expect(hanaRt.config.expressionWeights.customWink).toBe(0.3);

    // Mock VRM + AnimationMixer to test VRMA stopping and expression blendshape updates
    const setValue = vi.fn();
    const stopAllAction = vi.fn();
    const mockVrmScene = new THREE.Group();
    hanaRt.vrm = {
      scene: mockVrmScene,
      humanoid: { getNormalizedBoneNode: () => null },
      expressionManager: { setValue },
      lookAt: null,
      springBoneManager: null,
      update: vi.fn()
    } as unknown as LoadedCharacterRuntime["vrm"];
    hanaRt.mixer = {
      stopAllAction,
      update: vi.fn()
    } as unknown as THREE.AnimationMixer;
    hanaRt.activeVrmaKey = "vrma_1";

    manager.setCharacterAnimation("hana", "wave", "angry");
    expect(stopAllAction).toHaveBeenCalledTimes(1);
    expect(hanaRt.activeVrmaKey).toBeNull();
    expect(setValue).toHaveBeenCalledWith("angry", 0.9);
    expect(setValue).toHaveBeenCalledWith("happy", 0);

    // Direct runtime mutation (e.g. CharacterController) reconciled in update()
    setValue.mockClear();
    stopAllAction.mockClear();
    hanaRt.activeVrmaKey = "vrma_2";
    hanaRt.config.animation = "walk";
    hanaRt.config.expression = "sad";
    manager.update(0.016, 0.1, new THREE.Vector3(), new THREE.PerspectiveCamera(), 0);
    expect(stopAllAction).toHaveBeenCalledTimes(1);
    expect(hanaRt.activeVrmaKey).toBeNull();
    expect(setValue).toHaveBeenCalledWith("sad", 0.9);
    expect(setValue).toHaveBeenCalledWith("angry", 0);

    // resetCharactersToConfig restores spawn position/animation/expression while preserving controllerMode
    soraRt.config.controllerMode = "third_person";
    soraRt.container.position.set(4, 0, -4);
    manager.setCharacterAnimation("sora", "run", "angry");
    expect(soraRt.demoRig?.getExpression()).toBe("angry");
    manager.resetCharactersToConfig();
    expect(soraRt.container.position.x).toBeCloseTo(soraInput.position[0], 4);
    expect(soraRt.container.position.z).toBeCloseTo(soraInput.position[2], 4);
    expect(soraRt.config.animation).toBe("idle");
    expect(soraRt.config.expression).toBe("relaxed");
    expect(soraRt.demoRig?.getExpression()).toBe("relaxed");
    expect(soraRt.config.controllerMode).toBe("third_person");

    hanaRt.vrm = null;
    manager.dispose();
    shaderRegistry.dispose();
  });

  it("invokes onApplyCharacterState on FSM transitions and forceState without redundant calls", () => {
    const fsmDef = createFsmFromPreset("friendly_npc", "sora");
    const greetState = fsmDef.states.find((s) => s.id === "greet")!;
    const chatState = fsmDef.states.find((s) => s.id === "chat")!;

    const playerContainer = new THREE.Group();
    playerContainer.position.set(1.2, 0, 0);
    const soraContainer = new THREE.Group();
    soraContainer.position.set(0, 0, 0);

    const playerRt = {
      id: "hana",
      container: playerContainer,
      config: { controllerMode: "third_person", animation: "idle", expression: "neutral" }
    } as unknown as LoadedCharacterRuntime;
    const soraRt = {
      id: "sora",
      container: soraContainer,
      config: { controllerMode: "vn_stage", animation: "idle", expression: "relaxed" }
    } as unknown as LoadedCharacterRuntime;

    const applySpy = vi.fn((characterId: string, animation: string, expression: LoadedCharacterRuntime["config"]["expression"]) => {
      if (characterId === "sora") {
        soraRt.config.animation = animation;
        soraRt.config.expression = expression;
      }
    });
    const stateSpy = vi.fn();

    const ai = new AiBehaviorManager(new NeuralBehaviorRuntime(), {
      onFsmStateChanged: stateSpy,
      onNeuralTelemetry: vi.fn(),
      onApplyCharacterState: applySpy
    });
    ai.syncDefinitions([fsmDef]);

    const physics = new SimplePhysicsWorld();
    // Triggers idle -> greet because player is at distance 1.2
    ai.update({
      dt: 0.1,
      elapsedSec: 0.1,
      characters: [playerRt, soraRt],
      neuralConfigs: [],
      assets: [],
      variables: {},
      isNightLighting: false,
      physics
    });
    expect(applySpy).toHaveBeenCalledWith("sora", greetState.animation, greetState.expression);
    const callsAfterTransition = applySpy.mock.calls.length;

    // Next frame with unchanged state must not spam onApplyCharacterState
    ai.update({
      dt: 0.05,
      elapsedSec: 0.15,
      characters: [playerRt, soraRt],
      neuralConfigs: [],
      assets: [],
      variables: {},
      isNightLighting: false,
      physics
    });
    expect(applySpy.mock.calls.length).toBe(callsAfterTransition);

    // forceState triggers onApplyCharacterState for the new state
    ai.forceState("sora", "chat");
    expect(applySpy).toHaveBeenLastCalledWith("sora", chatState.animation, chatState.expression);

    // resetStates returns to initial state cleanly
    ai.resetStates();
    expect(stateSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ characterId: "sora", stateId: fsmDef.initialStateId })
    );
  });

  it("clamps CameraDirector FOV/speed, focuses target points, and updates TransformGizmo precision", () => {
    const fakeDoc = {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      ownerDocument: null as unknown
    };
    const fakeEl = {
      style: {},
      clientWidth: 1280,
      clientHeight: 720,
      ownerDocument: fakeDoc,
      getRootNode: () => fakeDoc,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      setPointerCapture: vi.fn(),
      releasePointerCapture: vi.fn(),
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 })
    } as unknown as HTMLElement;

    const director = new CameraDirector(fakeEl, 16 / 9);
    director.setFov(5);
    expect(director.getFov()).toBe(20);
    director.setFov(120);
    expect(director.getFov()).toBe(90);
    director.setFov(48);
    expect(director.getFov()).toBe(48);

    director.setNavigationSpeed(0.05);
    expect(director.getNavigationSpeed()).toBe(0.25);
    director.setNavigationSpeed(9);
    expect(director.getNavigationSpeed()).toBe(3);
    expect(director.controls.rotateSpeed).toBe(3);
    expect(director.controls.panSpeed).toBe(3);
    expect(director.controls.zoomSpeed).toBe(3);

    director.focusOnPoint(new THREE.Vector3(2, 1.2, -1), 2.5, 0);
    expect(director.controls.target.x).toBeCloseTo(2, 3);
    expect(director.controls.target.y).toBeCloseTo(1.2, 3);
    expect(director.controls.target.z).toBeCloseTo(-1, 3);
    expect(director.camera.position.distanceTo(director.controls.target)).toBeCloseTo(2.5, 2);

    const scene = new THREE.Scene();
    const gizmo = new TransformGizmoController(
      director.camera,
      fakeEl,
      scene,
      director.controls,
      vi.fn()
    );
    expect(gizmo.getSpace()).toBe("local");
    gizmo.setSpace("world");
    expect(gizmo.getSpace()).toBe("world");

    gizmo.setSnap({ enabled: true, translation: 0.5, rotationDeg: 30, scale: 0.25 });
    expect(gizmo.getSnap()).toEqual({
      enabled: true,
      translation: 0.5,
      rotationDeg: 30,
      scale: 0.25
    });

    gizmo.setSnap({ enabled: false });
    expect(gizmo.getSnap().enabled).toBe(false);

    gizmo.setSize(0.1);
    expect(gizmo.getSize()).toBe(0.35);
    gizmo.setSize(3);
    expect(gizmo.getSize()).toBe(1.5);

    const lightAnchor = new THREE.Group();
    scene.add(lightAnchor);
    gizmo.setMode("scale");
    gizmo.attach({ kind: "light", lightId: "dl_1" }, lightAnchor);
    expect(gizmo.getTarget()).toEqual({ kind: "light", lightId: "dl_1" });

    const colliderMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    scene.add(colliderMesh);
    gizmo.attach({ kind: "collider", colliderId: "col_1" }, colliderMesh);
    expect(gizmo.getTarget()).toEqual({ kind: "collider", colliderId: "col_1" });

    // Trigger target attaches and falls back to translate when rotate is requested
    const triggerGroup = new THREE.Group();
    scene.add(triggerGroup);
    gizmo.setMode("rotate");
    gizmo.attach({ kind: "trigger", triggerId: "trig_1" }, triggerGroup);
    expect(gizmo.getTarget()).toEqual({ kind: "trigger", triggerId: "trig_1" });

    // Camera axis snap preserves target and distance while aligning to requested axis
    const targetBefore = director.controls.target.clone();
    const distBefore = director.camera.position.distanceTo(targetBefore);
    director.snapToAxisView("front", 0);
    expect(director.controls.target.distanceTo(targetBefore)).toBeCloseTo(0, 3);
    expect(director.camera.position.distanceTo(targetBefore)).toBeCloseTo(distBefore, 2);
    expect(director.camera.position.z).toBeGreaterThan(targetBefore.z);

    director.snapToAxisView("top", 0);
    expect(director.camera.position.y).toBeGreaterThan(targetBefore.y + distBefore * 0.85);

    director.snapToAxisView("right", 0);
    expect(director.camera.position.x).toBeGreaterThan(targetBefore.x + distBefore * 0.85);

    gizmo.dispose();
    director.dispose();
  });

  it("supports RPG inventory, item usage HP clamping, item:<id> conditions, and 3D SceneTriggers", () => {
    const project = createSampleProject();
    project.variables = { hp: 85, maxHp: 100 };
    project.items = [
      {
        id: "pocion",
        name: "Poción",
        description: "Cura 30 HP",
        kind: "consumable",
        stackable: true,
        maxStack: 10,
        statEffects: [{ variable: "hp", op: "add", value: 30 }]
      },
      {
        id: "llave",
        name: "Llave",
        description: "Abre la puerta",
        kind: "key"
      }
    ];
    project.startingInventory = { pocion: 1 };

    const inventoryEvents: Record<string, number>[] = [];
    const nearbyEvents: (string | null)[] = [];
    const notifications: string[] = [];
    const dialogueStarts: string[] = [];

    const sys = new QuestEventSystem({
      onVariablesChanged: vi.fn(),
      onQuestsChanged: vi.fn(),
      onInventoryChanged: (inv) => inventoryEvents.push(inv),
      onNearbyTriggerChanged: (near) => nearbyEvents.push(near?.triggerId ?? null),
      onNotify: (msg) => notifications.push(msg),
      onStartDialogue: (id) => dialogueStarts.push(id),
      onPlayCinematic: vi.fn(),
      onSetLight: vi.fn(),
      onSetParticles: vi.fn(),
      onSetAnim: vi.fn(),
      onSetFsmState: vi.fn()
    });

    sys.resetRuntime(project);
    expect(sys.getItemCount("pocion")).toBe(1);
    expect(sys.checkCondition({ variable: "item:pocion", op: ">=", value: 1 })).toBe(true);
    expect(sys.checkCondition({ variable: "item:llave", op: ">=", value: 1 })).toBe(false);

    // Give and use consumable (clamps hp 85 + 30 -> 100 maxHp)
    sys.giveItem("llave", 1);
    expect(sys.checkCondition({ variable: "item:llave", op: "==", value: 1 })).toBe(true);
    expect(sys.useItem("pocion")).toBe(true);
    expect(sys.getVariables().hp).toBe(100);
    expect(sys.getItemCount("pocion")).toBe(0);

    // Export / import state preserves inventory
    sys.giveItem("pocion", 3);
    const snapshot = sys.exportState();
    expect(snapshot.inventory.pocion).toBe(3);
    sys.removeItem("pocion", 2);
    expect(sys.getItemCount("pocion")).toBe(1);
    sys.importState(snapshot);
    expect(sys.getItemCount("pocion")).toBe(3);

    // Test SceneTrigger enter (once) and interact
    const triggers = [
      {
        id: "t_enter",
        name: "Zona Entrada",
        enabled: true,
        once: true,
        kind: "enter" as const,
        position: [0, 0, 0] as [number, number, number],
        radius: 1.5,
        actions: [{ type: "notify" as const, message: "ENTERED_ONCE" }]
      },
      {
        id: "t_talk",
        name: "NPC",
        enabled: true,
        once: false,
        kind: "interact" as const,
        position: [0, 0, 0] as [number, number, number],
        radius: 2.0,
        promptLabel: "Hablar",
        actions: [{ type: "start_dialogue" as const, dialogueId: "main_story" }]
      }
    ];
    const playerContainer = new THREE.Group();
    playerContainer.position.set(0.5, 0, 0);
    const playerRt = { id: "player", container: playerContainer } as unknown as LoadedCharacterRuntime;

    sys.updateSceneTriggers(triggers, playerRt, false);
    expect(notifications.filter((m) => m === "ENTERED_ONCE")).toHaveLength(1);
    expect(sys.getActiveNearbyTrigger()?.triggerId).toBe("t_talk");
    expect(sys.interactWithNearbyTrigger(triggers)).toBe(true);
    expect(dialogueStarts).toEqual(["main_story"]);

    // Leaving and re-entering should NOT re-fire once=true enter trigger
    playerContainer.position.set(10, 0, 0);
    sys.updateSceneTriggers(triggers, playerRt, false);
    expect(sys.getActiveNearbyTrigger()).toBeNull();
    playerContainer.position.set(0.2, 0, 0);
    sys.updateSceneTriggers(triggers, playerRt, false);
    expect(notifications.filter((m) => m === "ENTERED_ONCE")).toHaveLength(1);
    expect(inventoryEvents.length).toBeGreaterThanOrEqual(4);
    expect(nearbyEvents).toContain("t_talk");
    expect(nearbyEvents).toContain(null);
  });

  it("executes DialogueRunner item nodes (give and remove)", () => {
    const itemCalls: string[] = [];
    const runner = new DialogueRunner({
      onDisplay: vi.fn(),
      onCamera: vi.fn(),
      onAnim: vi.fn(),
      onEffect: vi.fn(),
      onPlayCinematic: vi.fn(),
      onSwitchMode: vi.fn(),
      onItemAction: (n) => itemCalls.push(`${n.action}:${n.itemId}:${n.quantity ?? 1}`)
    });

    runner.start({
      id: "dlg_items",
      name: "Items Test",
      nodes: [
        { id: "i1", type: "item", action: "give", itemId: "pocion_vida", quantity: 2 },
        { id: "i2", type: "item", action: "remove", itemId: "pocion_vida", quantity: 1 }
      ]
    });

    expect(itemCalls).toEqual(["give:pocion_vida:2", "remove:pocion_vida:1"]);
  });

  it("computes multi-track cinematic timelines and supports playFromStep with progress", () => {
    const chain = {
      id: "cine_tl",
      name: "Timeline Test",
      steps: [
        { id: "s0", label: "Cam Intro", type: "camera" as const, durationSec: 1.5, parallel: true },
        { id: "s1", label: "Wave", type: "animation" as const, durationSec: 2.0 },
        { id: "s2", label: "FX", type: "effect" as const, durationSec: 1.0 },
        { id: "s3", label: "Wait", type: "wait" as const, durationSec: 0.5 }
      ]
    };

    const { totalDuration, spans } = computeCinematicTimeline(chain);
    expect(totalDuration).toBeCloseTo(3.5, 5);
    expect(spans).toHaveLength(4);
    expect(spans[0]).toMatchObject({ startSec: 0, endSec: 1.5, track: "camera" });
    expect(spans[1]).toMatchObject({ startSec: 0, endSec: 2.0, track: "animation" });
    expect(spans[2]).toMatchObject({ startSec: 2.0, endSec: 3.0, track: "effect" });
    expect(spans[3]).toMatchObject({ startSec: 3.0, endSec: 3.5, track: "other" });

    const executed: string[] = [];
    const progressEvents: { stepIndex: number; elapsedSec: number; totalDuration: number }[] = [];
    const onComplete = vi.fn();

    const player = new CinematicPlayer({
      onStepExecute: (step) => executed.push(step.id),
      onProgress: (info) =>
        progressEvents.push({
          stepIndex: info.stepIndex,
          elapsedSec: info.elapsedSec,
          totalDuration: info.totalDuration
        }),
      onComplete
    });

    player.playFromStep(chain, 2);
    expect(executed).toEqual(["s2"]);
    expect(progressEvents[0]).toMatchObject({ stepIndex: 2, totalDuration: 3.5 });
    expect(progressEvents[0].elapsedSec).toBeCloseTo(2.0, 5);

    player.update(0.25);
    expect(progressEvents.some((e) => e.elapsedSec > 2.2)).toBe(true);

    player.update(0.8);
    expect(executed).toEqual(["s2", "s3"]);

    player.update(0.6);
    expect(onComplete).toHaveBeenCalledWith("cine_tl");
    expect(player.isPlaying()).toBe(false);
  });

  it("updates and clamps AudioManager volumes at runtime via setVolumes", () => {
    const audio = new AudioManager();
    audio.setVolumes(0.25, 0.85);
    expect(audio.getState().bgmVolume).toBeCloseTo(0.25, 5);
    expect(audio.getState().sfxVolume).toBeCloseTo(0.85, 5);

    audio.setVolumes(-0.5, 2.4);
    expect(audio.getState().bgmVolume).toBe(0);
    expect(audio.getState().sfxVolume).toBe(1);
    audio.dispose();
  });

  it("builds centered solid prop colliders and manages ScenePropManager headlessly", () => {
    const props = [
      {
        id: "p_chest",
        name: "Cofre",
        kind: "builtin_prop" as const,
        builtinProp: "chest" as const,
        visible: true,
        position: [2, 0, -1] as [number, number, number],
        rotationDeg: [0, 45, 0] as [number, number, number],
        scale: [2, 1.5, 1] as [number, number, number],
        solid: true,
        colliderSize: [1, 1, 0.5] as [number, number, number]
      },
      {
        id: "p_crystal",
        name: "Cristal",
        kind: "builtin_prop" as const,
        builtinProp: "crystal" as const,
        visible: true,
        position: [0, 0, -2] as [number, number, number],
        rotationDeg: [0, 0, 0] as [number, number, number],
        scale: [1, 1, 1] as [number, number, number],
        solid: false
      },
      {
        id: "p_hidden",
        name: "Oculto",
        kind: "builtin_prop" as const,
        builtinProp: "crate" as const,
        visible: false,
        position: [1, 0, 1] as [number, number, number],
        rotationDeg: [0, 0, 0] as [number, number, number],
        scale: [1, 1, 1] as [number, number, number],
        solid: true
      }
    ];

    const colliders = buildSolidPropColliders(props);
    expect(colliders).toHaveLength(1);
    expect(colliders[0]).toMatchObject({
      id: "__prop_col_p_chest",
      shape: "box",
      position: [2, 0.75, -1],
      size: [2, 1.5, 0.5]
    });

    const scene = new THREE.Scene();
    const shaders = new ShaderRegistry();
    const manager = new ScenePropManager(scene, shaders);

    manager.syncProps(props, []);
    expect(manager.getPropCount()).toBe(3);
    // Only visible props are pickable
    expect(manager.getPickableHandles()).toHaveLength(2);
    expect(manager.getPropObject("p_chest")?.userData).toEqual({
      pickKind: "prop",
      id: "p_chest"
    });
    expect(() => manager.update(1.25)).not.toThrow();

    // Removing a prop removes its pivot and disposes cleanly
    manager.syncProps([props[1]], []);
    expect(manager.getPropCount()).toBe(1);
    expect(manager.getPropObject("p_chest")).toBeNull();
    expect(manager.getPickableHandles()).toHaveLength(1);

    manager.dispose();
    expect(manager.getPropCount()).toBe(0);
    shaders.dispose();
  });

  it("animates ScenePropManager states, drops hidden colliders, and supports export/import/reset", () => {
    const props = [
      {
        id: "p_chest",
        name: "Cofre",
        kind: "builtin_prop" as const,
        builtinProp: "chest" as const,
        visible: true,
        position: [0, 0, 0] as [number, number, number],
        rotationDeg: [0, 0, 0] as [number, number, number],
        scale: [1, 1, 1] as [number, number, number],
        solid: true
      },
      {
        id: "p_crystal",
        name: "Cristal",
        kind: "builtin_prop" as const,
        builtinProp: "crystal" as const,
        visible: true,
        position: [2, 0, 0] as [number, number, number],
        rotationDeg: [0, 0, 0] as [number, number, number],
        scale: [1, 1, 1] as [number, number, number],
        solid: true
      },
      {
        id: "p_crate",
        name: "Caja",
        kind: "builtin_prop" as const,
        builtinProp: "crate" as const,
        visible: true,
        position: [-2, 0, 0] as [number, number, number],
        rotationDeg: [0, 0, 0] as [number, number, number],
        scale: [1, 1, 1] as [number, number, number],
        solid: true
      }
    ];

    const scene = new THREE.Scene();
    const shaders = new ShaderRegistry();
    const manager = new ScenePropManager(scene, shaders);
    manager.syncProps(props, []);

    const lid = manager.getLidPivot("p_chest");
    expect(lid).not.toBeNull();
    expect(lid!.rotation.x).toBeCloseTo(0, 4);

    // Open chest animates lidPivot negatively around X
    expect(manager.setPropState("p_chest", "open")).toBe(true);
    for (let i = 0; i < 30; i++) {
      manager.update(i * 0.05, 0.05);
    }
    expect(lid!.rotation.x).toBeLessThan(-1.5);

    // Activate crystal & hide crate (drops crate from pickables & solid colliders)
    expect(manager.setPropState("p_crystal", "activated")).toBe(true);
    expect(manager.setPropState("p_crate", "hidden")).toBe(true);
    expect(manager.getPickableHandles()).toHaveLength(2);
    expect(buildSolidPropColliders(manager.getEffectiveSolidProps(props))).toHaveLength(2);

    const exported = manager.exportStates();
    expect(exported).toEqual({
      p_chest: "open",
      p_crystal: "activated",
      p_crate: "hidden"
    });

    // Reset restores authored initial state ("default") and brings crate back
    manager.resetStates();
    expect(manager.getPropState("p_chest")).toBe("default");
    expect(manager.getPropState("p_crate")).toBe("default");
    expect(lid!.rotation.x).toBeCloseTo(0, 4);
    expect(manager.getPickableHandles()).toHaveLength(3);
    expect(buildSolidPropColliders(manager.getEffectiveSolidProps(props))).toHaveLength(3);

    // Import restores saved states immediately
    manager.importStates(exported);
    expect(manager.getPropState("p_chest")).toBe("open");
    expect(manager.getPropState("p_crate")).toBe("hidden");
    expect(lid!.rotation.x).toBeLessThan(-1.5);
    expect(manager.getPickableHandles()).toHaveLength(2);

    manager.dispose();
    shaders.dispose();
  });

  it("executes set_prop_state and quick_save trigger actions, emits item notification kinds, and keeps linkedPropId", () => {
    const notifications: { msg: string; kind: string }[] = [];
    const propCalls: string[] = [];
    const saveCalls: string[] = [];
    const nearbySeen: { triggerId: string; linkedPropId?: string; position?: [number, number, number] }[] = [];

    const sys = new QuestEventSystem({
      onVariablesChanged: vi.fn(),
      onQuestsChanged: vi.fn(),
      onNearbyTriggerChanged: (near) => {
        if (near) {
          nearbySeen.push({
            triggerId: near.triggerId,
            linkedPropId: near.linkedPropId,
            position: near.position
          });
        }
      },
      onNotify: (msg, kind) => notifications.push({ msg, kind }),
      onStartDialogue: vi.fn(),
      onPlayCinematic: vi.fn(),
      onSetLight: vi.fn(),
      onSetParticles: vi.fn(),
      onSetAnim: vi.fn(),
      onSetFsmState: vi.fn(),
      onSetPropState: (propId, state) => propCalls.push(`${propId}:${state}`),
      onQuickSave: (slotId) => saveCalls.push(slotId)
    });

    const proj = createSampleProject();
    proj.items = [
      { id: "llave_antigua", name: "Llave Antigua", description: "Llave", kind: "key" }
    ];
    sys.resetRuntime(proj);

    const triggers = [
      {
        id: "t_chest",
        name: "Cofre",
        enabled: true,
        once: true,
        kind: "interact" as const,
        position: [1, 0, 0] as [number, number, number],
        radius: 2.0,
        promptLabel: "Abrir Cofre",
        linkedPropId: "prop_cofre",
        actions: [
          { type: "set_prop_state" as const, propId: "prop_cofre", state: "open" as const },
          { type: "give_item" as const, itemId: "llave_antigua", quantity: 1 },
          { type: "remove_item" as const, itemId: "llave_antigua", quantity: 1 },
          { type: "quick_save" as const, slotId: "slot_2" }
        ]
      }
    ];

    const playerObj = new THREE.Group();
    playerObj.position.set(1.2, 0, 0);
    const playerRt = { id: "jugador", container: playerObj } as unknown as LoadedCharacterRuntime;

    sys.updateSceneTriggers(triggers, playerRt, false);
    expect(nearbySeen[0]).toEqual({
      triggerId: "t_chest",
      linkedPropId: "prop_cofre",
      position: [1, 0, 0]
    });

    expect(sys.interactWithNearbyTrigger(triggers)).toBe(true);
    expect(propCalls).toEqual(["prop_cofre:open"]);
    expect(saveCalls).toEqual(["slot_2"]);
    expect(notifications.some((n) => n.kind === "item" && n.msg.includes("+1 Llave Antigua"))).toBe(true);
    expect(notifications.some((n) => n.kind === "item" && n.msg.includes("-1 Llave Antigua"))).toBe(true);
  });

  it("supports DialogueRunner text interpolation, auto-camera, voice clip lifecycle, and prop_state nodes", () => {
    const camPresets: string[] = [];
    const propCalls: string[] = [];
    const voiceCalls: (string | undefined)[] = [];
    const displayed: { text: string; hasVoiceClip?: boolean; choices?: string[] }[] = [];

    const vars: Record<string, string | number | boolean> = { oro: 42 };
    const inv: Record<string, number> = { llave_antigua: 1 };

    const runner = new DialogueRunner({
      onDisplay: (state) => {
        if (state.active) {
          displayed.push({
            text: state.text,
            hasVoiceClip: state.hasVoiceClip,
            choices: state.choices.map((c) => c.label)
          });
        }
      },
      onCamera: (node) => camPresets.push(`${node.shot.preset}:${node.shot.targetCharacterId ?? ""}`),
      onAnim: vi.fn(),
      onEffect: vi.fn(),
      onPlayCinematic: vi.fn(),
      onSwitchMode: vi.fn(),
      onFormatText: (t) =>
        t
          .replace("{oro}", String(vars.oro))
          .replace("{item:llave_antigua}", String(inv.llave_antigua ?? 0)),
      onPropState: (node) => propCalls.push(`${node.propId}:${node.state}`),
      onPlayVoice: (assetId, speakerId) => {
        voiceCalls.push(assetId ? `${assetId}:${speakerId ?? ""}` : undefined);
        return Boolean(assetId);
      }
    });

    const authoredChoices = [
      { id: "c1", label: "Usar llave ({item:llave_antigua})" }
    ];

    runner.start({
      id: "etapa8_dlg",
      name: "Etapa 8",
      nodes: [
        {
          id: "n1",
          type: "say",
          speakerId: "guia",
          speakerName: "Guía",
          cameraPreset: "closeup",
          voiceAssetId: "voice_1",
          text: "Tienes {oro} monedas."
        },
        {
          id: "n2",
          type: "prop_state",
          propId: "prop_portal",
          state: "activated"
        },
        {
          id: "n3",
          type: "choice",
          prompt: "¿Entras con {oro}?",
          choices: authoredChoices
        }
      ]
    });

    expect(displayed[0]).toEqual({
      text: "Tienes 42 monedas.",
      hasVoiceClip: true,
      choices: []
    });
    expect(camPresets).toEqual(["closeup:guia"]);
    expect(voiceCalls).toEqual(["voice_1:guia"]);

    runner.next();
    expect(propCalls).toEqual(["prop_portal:activated"]);
    expect(displayed[1]).toEqual({
      text: "¿Entras con 42?",
      hasVoiceClip: undefined,
      choices: ["Usar llave (1)"]
    });
    // Authored choice label must remain untouched
    expect(authoredChoices[0].label).toBe("Usar llave ({item:llave_antigua})");
    // Voice clip should stop upon entering choice / stopping
    expect(voiceCalls[voiceCalls.length - 1]).toBeUndefined();

    runner.stop();
    expect(voiceCalls[voiceCalls.length - 1]).toBeUndefined();
  });

  it("enforces conditional locked interact/enter triggers without consuming once until unlocked", () => {
    const notifications: { msg: string; kind: string }[] = [];
    const sfxCalls: string[] = [];
    const propCalls: string[] = [];
    const nearbyEvents: { locked?: boolean; lockedMessage?: string; promptLabel: string }[] = [];

    const sys = new QuestEventSystem({
      onVariablesChanged: vi.fn(),
      onQuestsChanged: vi.fn(),
      onNearbyTriggerChanged: (near) => {
        if (near) {
          nearbyEvents.push({
            locked: near.locked,
            lockedMessage: near.lockedMessage,
            promptLabel: near.promptLabel
          });
        }
      },
      onNotify: (msg, kind) => notifications.push({ msg, kind }),
      onStartDialogue: vi.fn(),
      onPlayCinematic: vi.fn(),
      onSetLight: vi.fn(),
      onSetParticles: vi.fn(),
      onSetAnim: vi.fn(),
      onSetFsmState: vi.fn(),
      onPlaySfx: (sfx) => sfxCalls.push(sfx),
      onSetPropState: (propId, state) => propCalls.push(`${propId}:${state}`)
    });

    const proj = createSampleProject();
    proj.items = [
      { id: "llave_antigua", name: "Llave Antigua", description: "Llave", kind: "key" }
    ];
    sys.resetRuntime(proj);

    const triggers = [
      {
        id: "t_portal",
        name: "Portal Sellado",
        enabled: true,
        once: true,
        kind: "interact" as const,
        position: [0, 0, 0] as [number, number, number],
        radius: 2.0,
        promptLabel: "Portal ({item:llave_antigua}/1)",
        conditions: [{ variable: "item:llave_antigua", op: ">=" as const, value: 1 }],
        lockedMessage: "Falta llave ({item:llave_antigua}/1)",
        actions: [
          { type: "set_prop_state" as const, propId: "prop_portal", state: "activated" as const },
          { type: "notify" as const, message: "¡Abierto con {item:llave_antigua} llave!" }
        ]
      },
      {
        id: "t_enter_locked",
        name: "Zona Sellada",
        enabled: true,
        once: true,
        kind: "enter" as const,
        position: [5, 0, 0] as [number, number, number],
        radius: 1.5,
        conditions: [{ variable: "item:llave_antigua", op: ">=" as const, value: 1 }],
        lockedMessage: "Acceso denegado ({item:llave_antigua}/1)",
        actions: [
          { type: "notify" as const, message: "Zona desbloqueada" }
        ]
      }
    ];

    const playerObj = new THREE.Group();
    playerObj.position.set(0, 0, 0);
    const playerRt = { id: "jugador", container: playerObj } as unknown as LoadedCharacterRuntime;

    // 1. Locked interact trigger
    sys.updateSceneTriggers(triggers, playerRt, false);
    expect(nearbyEvents[nearbyEvents.length - 1]).toEqual({
      locked: true,
      lockedMessage: "Falta llave (0/1)",
      promptLabel: "Portal (0/1)"
    });
    expect(sys.interactWithNearbyTrigger(triggers)).toBe(true);
    expect(sfxCalls).toContain("select");
    expect(notifications.some((n) => n.msg === "Falta llave (0/1)")).toBe(true);
    expect(propCalls).toHaveLength(0);

    // 2. Locked enter trigger should notify and not consume once
    playerObj.position.set(5, 0, 0);
    sys.updateSceneTriggers(triggers, playerRt, false);
    expect(notifications.some((n) => n.msg === "Acceso denegado (0/1)")).toBe(true);
    expect(notifications.some((n) => n.msg === "Zona desbloqueada")).toBe(false);

    // Leave enter zone and give key
    playerObj.position.set(10, 0, 0);
    sys.updateSceneTriggers(triggers, playerRt, false);
    sys.giveItem("llave_antigua", 1, false);

    // 3. Re-enter unlocked enter trigger -> fires once
    playerObj.position.set(5, 0, 0);
    sys.updateSceneTriggers(triggers, playerRt, false);
    expect(notifications.some((n) => n.msg === "Zona desbloqueada")).toBe(true);

    // 4. Unlocked interact trigger -> fires actions and consumes once
    playerObj.position.set(0, 0, 0);
    sys.updateSceneTriggers(triggers, playerRt, false);
    expect(nearbyEvents[nearbyEvents.length - 1]).toEqual({
      locked: false,
      lockedMessage: undefined,
      promptLabel: "Portal (1/1)"
    });
    expect(sys.interactWithNearbyTrigger(triggers)).toBe(true);
    expect(propCalls).toEqual(["prop_portal:activated"]);
    expect(notifications.some((n) => n.msg === "¡Abierto con 1 llave!")).toBe(true);
    // Already consumed once
    sys.updateSceneTriggers(triggers, playerRt, false);
    expect(sys.getActiveNearbyTrigger()).toBeNull();
  });

  it("isolates lip-sync amplitude to the active speaker in multi-character scenes", () => {
    const scene = new THREE.Scene();
    const shaderRegistry = new ShaderRegistry();
    const mgr = new VrmCharacterManager(scene, shaderRegistry);
    const sample = createSampleProject();
    const baseChar = sample.scenes[0].characters[0];

    mgr.syncCharacters(
      [
        { ...baseChar, id: "char_a", name: "Alice", assetId: "builtin:demo-humanoid" },
        { ...baseChar, id: "char_b", name: "Bob", assetId: "builtin:demo-humanoid" }
      ],
      []
    );

    const charA = mgr.getCharacter("char_a")!;
    const charB = mgr.getCharacter("char_b")!;
    const spyA = vi.spyOn(charA.demoRig!, "setMouthOpen");
    const spyB = vi.spyOn(charB.demoRig!, "setMouthOpen");

    const cam = new THREE.PerspectiveCamera();
    const wind = new THREE.Vector3();
    mgr.update(1 / 60, 0.1, wind, cam, 0.8, "char_a");

    expect(spyA).toHaveBeenCalled();
    expect(spyB).toHaveBeenCalled();
    expect(spyA.mock.calls[0][0]).toBeGreaterThan(0.5);
    expect(spyB.mock.calls[0][0]).toBe(0);

    mgr.dispose();
    shaderRegistry.dispose();
  });
});
