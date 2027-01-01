import { describe, expect, it } from "vitest";
import { createSampleProject } from "./sampleProject.js";
import { parseStoryDSL, serializeStoryDSL } from "./dsl.js";
import { validateProject } from "./validate.js";
import {
  BUILTIN_SCENE_PROP_LIST,
  createDefaultBattleEncounter,
  createFsmFromPreset,
  createTriggerForProp,
  getDefaultInteractionPresetForProp,
  getTextSpeedTiming,
  PROP_INTERACTION_PRESET_LIST,
  resolveGameUiConfig
} from "./presets.js";
import { FREE_ASSET_CATALOG, freePresetToAssetEntry } from "./freePresets.js";
import { createNewProject, createProjectFromTemplate, PROJECT_TEMPLATES } from "./templates.js";
import { POSE_EDITABLE_BONES, POSE_PRESET_LIST } from "./poses.js";
import { interpolateGameText } from "./interpolation.js";

describe("@vrmstage/project-schema", () => {
  it("validates the built-in Phase 2 sample project with zero errors", () => {
    const project = createSampleProject();
    const issues = validateProject(project);
    expect(issues.filter((i) => i.severity === "error")).toHaveLength(0);
    expect(project.quests?.length).toBeGreaterThanOrEqual(1);
    expect(project.events?.length).toBeGreaterThanOrEqual(1);
    expect(project.stateMachines?.length).toBeGreaterThanOrEqual(1);
    expect(project.neuralBehaviors?.length).toBeGreaterThanOrEqual(1);
  });

  it("detects broken jump, branch, quest, and FSM references", () => {
    const project = createSampleProject();
    project.dialogues[0].nodes.push(
      {
        id: "broken_jump",
        type: "jump",
        targetNodeId: "does_not_exist"
      },
      {
        id: "broken_branch",
        type: "branch",
        condition: { variable: "afinidad", op: ">=", value: 2 },
        trueNodeId: "missing_true",
        falseNodeId: "missing_false"
      },
      {
        id: "broken_quest",
        type: "quest",
        action: "start",
        questId: "missing_quest"
      }
    );
    project.stateMachines?.push({
      id: "bad_fsm",
      name: "Bad FSM",
      characterId: "sora",
      enabled: true,
      preset: "custom",
      initialStateId: "ghost",
      states: [{ id: "idle", name: "Idle", behavior: "idle", animation: "idle", expression: "neutral" }],
      transitions: [{ id: "t1", fromStateId: "idle", toStateId: "nope", trigger: { type: "timer", seconds: 1 } }]
    });

    const issues = validateProject(project);
    expect(issues.some((i) => i.severity === "error" && i.message.includes("does_not_exist"))).toBe(true);
    expect(issues.some((i) => i.severity === "error" && i.message.includes("missing_true"))).toBe(true);
    expect(issues.some((i) => i.severity === "error" && i.message.includes("missing_false"))).toBe(true);
    expect(issues.some((i) => i.severity === "error" && i.message.includes("missing_quest"))).toBe(true);
    expect(issues.some((i) => i.severity === "error" && i.message.includes("ghost"))).toBe(true);
    expect(issues.some((i) => i.severity === "error" && i.message.includes("nope"))).toBe(true);
  });

  it("round-trips a dialogue graph including Phase 2 directives through VRMStory DSL", () => {
    const project = createSampleProject();
    const original = project.dialogues[0];
    const dslText = serializeStoryDSL(original);
    const parsed = parseStoryDSL(dslText, original.id, original.name);

    expect(parsed.errors).toHaveLength(0);
    expect(parsed.graph.nodes).toHaveLength(original.nodes.length);
    expect(parsed.graph.nodes[1]).toMatchObject({
      type: "say",
      speakerName: "Hana",
      expression: "happy",
      animation: "wave"
    });
    expect(parsed.graph.nodes[2]).toMatchObject({
      type: "quest",
      action: "complete_objective",
      questId: "quest_explore",
      objectiveId: "obj_talk"
    });
    expect(parsed.graph.nodes[4]).toMatchObject({
      type: "choice"
    });

    const phase2Dsl = `
@set visitado_neon = true
@add afinidad 2
@if afinidad >= 3 goto win_node else retry_node
@quest start quest_explore
@quest objective quest_explore obj_talk
@quest complete quest_explore
label win_node:
Hana [happy]: "¡Ganaste!"
label retry_node:
Hana [sad]: "Intenta otra vez."
`;
    const p2 = parseStoryDSL(phase2Dsl);
    expect(p2.errors).toHaveLength(0);
    const serialized = serializeStoryDSL(p2.graph);
    const reparsed = parseStoryDSL(serialized);
    expect(reparsed.errors).toHaveLength(0);
    expect(reparsed.graph.nodes).toHaveLength(p2.graph.nodes.length);
    expect(reparsed.graph.nodes[0]).toMatchObject({ type: "set_var", variable: "visitado_neon", value: true });
    expect(reparsed.graph.nodes[1]).toMatchObject({ type: "set_var", variable: "afinidad", op: "add", value: 2 });
    expect(reparsed.graph.nodes[2]).toMatchObject({
      type: "branch",
      trueNodeId: "win_node",
      falseNodeId: "retry_node"
    });
  });

  it("reports line-accurate syntax errors in DSL", () => {
    const badDsl = `
Hana [happy]: "Todo bien aquí"
@unknowncmd foo=bar
linea sin formato
`;
    const parsed = parseStoryDSL(badDsl);
    expect(parsed.errors).toHaveLength(2);
    expect(parsed.errors[0].line).toBe(3);
    expect(parsed.errors[1].line).toBe(4);
  });

  it("creates valid state machines from all 5 pre-made FSM presets", () => {
    const presets = [
      "friendly_npc",
      "guard_patrol",
      "companion_follow",
      "stage_performer",
      "neural_hybrid"
    ] as const;

    for (const preset of presets) {
      const fsm = createFsmFromPreset(preset, "sora", "nn_sora");
      const proj = createSampleProject();
      proj.stateMachines = [fsm];
      const errors = validateProject(proj).filter((i) => i.severity === "error");
      expect(errors).toHaveLength(0);
      expect(fsm.states.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("exposes a valid open-license FREE_ASSET_CATALOG covering all asset roles", () => {
    expect(FREE_ASSET_CATALOG.length).toBeGreaterThanOrEqual(12);
    const roles = new Set(FREE_ASSET_CATALOG.map((p) => p.role));
    expect(roles.has("avatar")).toBe(true);
    expect(roles.has("animation")).toBe(true);
    expect(roles.has("accessory")).toBe(true);
    expect(roles.has("environment")).toBe(true);

    const ids = new Set<string>();
    const project = createSampleProject();

    for (const preset of FREE_ASSET_CATALOG) {
      expect(ids.has(preset.id)).toBe(false);
      ids.add(preset.id);
      expect(preset.license.trim().length).toBeGreaterThan(0);
      expect(preset.author.trim().length).toBeGreaterThan(0);
      expect(preset.sourceUrl.startsWith("https://")).toBe(true);
      expect(
        preset.url.startsWith("https://") || preset.url.startsWith("./presets/")
      ).toBe(true);

      const entry = freePresetToAssetEntry(preset);
      expect(entry.id).toBe(preset.id);
      expect(entry.kind).toBe(preset.kind);
      expect(entry.url).toBe(preset.url);
      project.assets.push(entry);
    }

    const errors = validateProject(project).filter((i) => i.severity === "error");
    expect(errors).toHaveLength(0);
  });

  it("creates valid starter projects from all 4 genre templates", () => {
    expect(PROJECT_TEMPLATES).toHaveLength(4);
    for (const tpl of PROJECT_TEMPLATES) {
      const proj = createProjectFromTemplate(tpl.id);
      const errors = validateProject(proj).filter((i) => i.severity === "error");
      expect(errors).toHaveLength(0);
      expect(proj.scenes[0].characters.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("round-trips @bgm and @sfx directives through VRMStory DSL", () => {
    const audioDsl = `
@bgm anime_chill
@sfx chime
Hana [happy]: "¡Escucha la música!"
`;
    const parsed = parseStoryDSL(audioDsl, "audio_dlg", "Audio Test");
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.graph.nodes[0]).toMatchObject({ type: "audio", bgm: "anime_chill" });
    expect(parsed.graph.nodes[1]).toMatchObject({ type: "audio", sfx: "chime" });

    const serialized = serializeStoryDSL(parsed.graph);
    expect(serialized).toContain("@bgm anime_chill");
    expect(serialized).toContain("@sfx chime");

    const reparsed = parseStoryDSL(serialized, "audio_dlg", "Audio Test");
    expect(reparsed.errors).toHaveLength(0);
    expect(reparsed.graph.nodes).toHaveLength(3);
  });

  it("round-trips @scene directive and flags missing scene references in validation", () => {
    const sceneDsl = `@scene scene_2 fade=fade_black dialogue=dlg_2`;
    const parsed = parseStoryDSL(sceneDsl, "scene_dlg", "Scene Test");
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.graph.nodes[0]).toMatchObject({
      type: "scene",
      sceneId: "scene_2",
      fade: "fade_black",
      startDialogueId: "dlg_2"
    });

    const serialized = serializeStoryDSL(parsed.graph);
    expect(serialized).toContain("@scene scene_2 fade=fade_black dialogue=dlg_2");
    const reparsed = parseStoryDSL(serialized, "scene_dlg", "Scene Test");
    expect(reparsed.errors).toHaveLength(0);
    expect(reparsed.graph.nodes[0]).toMatchObject({
      type: "scene",
      sceneId: "scene_2",
      fade: "fade_black",
      startDialogueId: "dlg_2"
    });

    const project = createSampleProject();
    project.dialogues[0].nodes.push({
      id: "bad_scene_node",
      type: "scene",
      sceneId: "missing_scene_a"
    });
    project.events?.push({
      id: "bad_scene_event",
      name: "Bad Scene Transition",
      enabled: true,
      trigger: { type: "manual" },
      conditions: [],
      actions: [{ type: "change_scene", sceneId: "missing_scene_b" }]
    });

    const issues = validateProject(project);
    expect(issues.some((i) => i.severity === "error" && i.message.includes("missing_scene_a"))).toBe(true);
    expect(issues.some((i) => i.severity === "error" && i.message.includes("missing_scene_b"))).toBe(true);
  });

  it("exposes 6 curated pose presets, 11 editable bones, and validates poseOverrides/customPoses", () => {
    expect(POSE_PRESET_LIST).toHaveLength(6);
    expect(POSE_EDITABLE_BONES).toHaveLength(11);
    const ids = new Set(POSE_PRESET_LIST.map((p) => p.id));
    expect(ids.size).toBe(6);

    const project = createSampleProject();
    const char = project.scenes[0].characters[0];
    char.poseOverrides = { ...POSE_PRESET_LIST[1].bones };
    char.customPoses = [
      { id: "pose_custom_1", name: "Mi Pose", bones: { head: [10, -15, 0] } }
    ];
    expect(validateProject(project).filter((i) => i.severity === "error")).toHaveLength(0);
  });

  it("flags missing environment, VRMA, audio, video assets, invalid colliders, and broken event actions", () => {
    const project = createSampleProject();
    const scene = project.scenes[0];
    scene.environmentAssetId = "missing_env_glb";
    scene.physics.stageRadius = 0;
    scene.physics.colliders.push({
      id: "bad_col",
      name: "Bad Collider",
      shape: "box",
      position: [0, 0, 0],
      size: [1, 0, -2]
    });
    scene.characters[0].animation = "vrma:missing_vrma_char";
    project.dialogues[0].nodes.push({
      id: "bad_audio_node",
      type: "audio",
      audioAssetId: "missing_dlg_audio"
    });
    project.cinematics[0].steps.push(
      {
        id: "bad_video_step",
        label: "Video",
        type: "video",
        durationSec: 1,
        videoAssetId: "missing_video_asset"
      },
      {
        id: "bad_cine_audio_step",
        label: "Audio",
        type: "animation",
        durationSec: 1,
        animation: "vrma:missing_vrma_step",
        audioAssetId: "missing_step_audio"
      }
    );
    project.events?.push({
      id: "bad_ev_actions",
      name: "Bad actions",
      enabled: true,
      trigger: { type: "manual" },
      conditions: [],
      actions: [
        { type: "start_dialogue", dialogueId: "missing_dlg_ev" },
        { type: "play_cinematic", cinematicId: "missing_cine_ev" },
        { type: "start_quest", questId: "missing_quest_ev" }
      ]
    });

    const issues = validateProject(project);
    expect(issues.some((i) => i.severity === "warning" && i.message.includes("missing_env_glb"))).toBe(true);
    expect(issues.some((i) => i.severity === "warning" && i.path.includes("stageRadius"))).toBe(true);
    expect(issues.some((i) => i.severity === "warning" && i.path.includes("bad_col"))).toBe(true);
    expect(issues.some((i) => i.severity === "warning" && i.message.includes("missing_vrma_char"))).toBe(true);
    expect(issues.some((i) => i.severity === "warning" && i.message.includes("missing_dlg_audio"))).toBe(true);
    expect(issues.some((i) => i.severity === "warning" && i.message.includes("missing_video_asset"))).toBe(true);
    expect(issues.some((i) => i.severity === "warning" && i.message.includes("missing_vrma_step"))).toBe(true);
    expect(issues.some((i) => i.severity === "warning" && i.message.includes("missing_step_audio"))).toBe(true);
    expect(issues.some((i) => i.severity === "error" && i.message.includes("missing_dlg_ev"))).toBe(true);
    expect(issues.some((i) => i.severity === "error" && i.message.includes("missing_cine_ev"))).toBe(true);
    expect(issues.some((i) => i.severity === "error" && i.message.includes("missing_quest_ev"))).toBe(true);
  });

  it("creates clean valid starter projects for blank, vn_3d, and rpg_3d genres", () => {
    const blank = createNewProject({ title: "Vacío", genre: "blank" });
    expect(validateProject(blank).filter((i) => i.severity === "error")).toHaveLength(0);
    expect(blank.meta.genre).toBe("blank");
    expect(blank.meta.id).toBeTruthy();
    expect(blank.scenes[0].characters).toHaveLength(0);
    expect(blank.dialogues[0].nodes).toHaveLength(0);

    const vn = createNewProject({ title: "Mi VN", genre: "vn_3d" });
    expect(validateProject(vn).filter((i) => i.severity === "error")).toHaveLength(0);
    expect(vn.meta.genre).toBe("vn_3d");
    expect(vn.scenes[0].characters).toHaveLength(1);
    expect(vn.dialogues[0].nodes).toHaveLength(3);

    const rpg = createNewProject({ title: "Mi RPG", genre: "rpg_3d" });
    expect(validateProject(rpg).filter((i) => i.severity === "error")).toHaveLength(0);
    expect(rpg.meta.genre).toBe("rpg_3d");
    expect(rpg.scenes[0].characters.some((c) => c.controllerMode === "third_person")).toBe(true);
    expect(rpg.variables?.hp).toBe(100);
    expect(rpg.quests?.length).toBe(1);
    expect(rpg.stateMachines?.length).toBe(1);
    expect(rpg.items?.length).toBe(3);
    expect(rpg.startingInventory?.pocion_vida).toBe(2);
    expect(rpg.startingEquippedItems).toContain("espada_novato");
    expect(rpg.battles?.length).toBe(1);
    expect(rpg.battles?.[0].id).toBe("battle_guardian");
    expect(rpg.dialogues[0].nodes.some((n) => n.type === "battle")).toBe(true);
    expect(rpg.quests?.[0].objectives).toHaveLength(3);
    expect(rpg.scenes[0].triggers?.length).toBe(4);
    expect(rpg.scenes[0].triggers?.[0].kind).toBe("interact");
    expect(rpg.scenes[0].triggers?.[1]).toMatchObject({
      id: "trig_cofre",
      linkedPropId: "prop_cofre"
    });
    expect(rpg.scenes[0].triggers?.[2]).toMatchObject({
      id: "trig_cristal",
      linkedPropId: "prop_cristal"
    });
    expect(rpg.scenes[0].triggers?.[3]).toMatchObject({
      id: "trig_portal",
      linkedPropId: "prop_portal",
      conditions: [{ variable: "item:llave_antigua", op: ">=", value: 1 }]
    });
    expect(rpg.dialogues).toHaveLength(2);
    expect(rpg.dialogues.map((d) => d.id)).toEqual(["main_story", "dlg_portal"]);
  });

  it("round-trips RPG item DSL directives and @if item:<id> conditions", () => {
    const rpgDsl = `
@give_item pocion_vida 2
@remove_item pocion_vida
@if item:llave_antigua >= 1 goto abierta else cerrada
label abierta:
Guía [happy]: "Puedes pasar."
label cerrada:
Guía [sad]: "Necesitas la llave."
`;
    const parsed = parseStoryDSL(rpgDsl, "rpg_dlg", "RPG DSL");
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.graph.nodes[0]).toMatchObject({
      type: "item",
      action: "give",
      itemId: "pocion_vida",
      quantity: 2
    });
    expect(parsed.graph.nodes[1]).toMatchObject({
      type: "item",
      action: "remove",
      itemId: "pocion_vida",
      quantity: 1
    });
    expect(parsed.graph.nodes[2]).toMatchObject({
      type: "branch",
      condition: { variable: "item:llave_antigua", op: ">=", value: 1 },
      trueNodeId: "abierta",
      falseNodeId: "cerrada"
    });

    const serialized = serializeStoryDSL(parsed.graph);
    expect(serialized).toContain("@give_item pocion_vida 2");
    expect(serialized).toContain("@remove_item pocion_vida");
    expect(serialized).toContain("@if item:llave_antigua >= 1 goto abierta else cerrada");

    const reparsed = parseStoryDSL(serialized, "rpg_dlg", "RPG DSL");
    expect(reparsed.errors).toHaveLength(0);
    expect(reparsed.graph.nodes).toHaveLength(parsed.graph.nodes.length);
  });

  it("warns on invalid scene trigger radius and missing itemId references", () => {
    const project = createNewProject({ title: "RPG Check", genre: "rpg_3d" });
    project.scenes[0].triggers?.push({
      id: "bad_trig",
      name: "Bad Trigger",
      enabled: true,
      kind: "enter",
      position: [0, 0, 0],
      radius: 0,
      actions: [{ type: "give_item", itemId: "missing_trig_item", quantity: 1 }]
    });
    project.dialogues[0].nodes.push({
      id: "bad_item_node",
      type: "item",
      action: "give",
      itemId: "missing_dlg_item",
      quantity: 1
    });
    project.events?.push({
      id: "bad_item_ev",
      name: "Bad Item Event",
      enabled: true,
      trigger: { type: "manual" },
      conditions: [],
      actions: [{ type: "remove_item", itemId: "missing_ev_item", quantity: 1 }]
    });

    const issues = validateProject(project);
    expect(issues.some((i) => i.severity === "warning" && i.path.includes("bad_trig.radius"))).toBe(true);
    expect(issues.some((i) => i.severity === "warning" && i.message.includes("missing_trig_item"))).toBe(true);
    expect(issues.some((i) => i.severity === "warning" && i.message.includes("missing_dlg_item"))).toBe(true);
    expect(issues.some((i) => i.severity === "warning" && i.message.includes("missing_ev_item"))).toBe(true);
  });

  it("seeds cameraBookmarks on vn_3d/rpg_3d starters and warns on invalid custom bookmark coordinates", () => {
    const vn = createNewProject({ title: "VN Cams", genre: "vn_3d" });
    const rpg = createNewProject({ title: "RPG Cams", genre: "rpg_3d" });
    const blank = createNewProject({ title: "Blank Cams", genre: "blank" });

    expect((vn.scenes[0].cameraBookmarks ?? []).length).toBeGreaterThanOrEqual(2);
    expect((rpg.scenes[0].cameraBookmarks ?? []).length).toBeGreaterThanOrEqual(2);
    expect(blank.scenes[0].cameraBookmarks ?? []).toHaveLength(0);

    vn.scenes[0].cameraBookmarks?.push({
      id: "cam_broken",
      name: "Vista Rota",
      shot: { preset: "custom", position: [0, 1] as unknown as [number, number, number] }
    });
    const issues = validateProject(vn);
    expect(
      issues.some((i) => i.severity === "warning" && i.path.includes("cam_broken"))
    ).toBe(true);
  });

  it("seeds genre-specific gameUi defaults, clamps opacity, exposes text timings, and validates cover/opacity", () => {
    const vn = createNewProject({ title: "VN UI", genre: "vn_3d" });
    const rpg = createNewProject({ title: "RPG UI", genre: "rpg_3d" });
    const blank = createNewProject({ title: "Blank UI", genre: "blank" });

    expect(vn.gameUi?.themePreset).toBe("sakura_vn");
    expect(rpg.gameUi?.themePreset).toBe("rpg_gold");
    expect(blank.gameUi?.themePreset).toBe("midnight_glass");

    expect(resolveGameUiConfig({ dialogueOpacity: 0.1 }, "vn_3d").dialogueOpacity).toBe(0.5);
    expect(resolveGameUiConfig({ dialogueOpacity: 2.0 }, "rpg_3d").dialogueOpacity).toBe(1);

    expect(getTextSpeedTiming("slow").intervalMs).toBeGreaterThan(
      getTextSpeedTiming("normal").intervalMs
    );
    expect(getTextSpeedTiming("fast").intervalMs).toBeLessThan(
      getTextSpeedTiming("normal").intervalMs
    );
    expect(getTextSpeedTiming("instant").intervalMs).toBe(0);

    vn.gameUi = {
      ...vn.gameUi!,
      titleCoverAssetId: "missing_cover_tex",
      dialogueOpacity: 0.05
    };
    const issues = validateProject(vn);
    expect(
      issues.some((i) => i.severity === "warning" && i.path === "$.gameUi.titleCoverAssetId")
    ).toBe(true);
    expect(
      issues.some((i) => i.severity === "warning" && i.path === "$.gameUi.dialogueOpacity")
    ).toBe(true);
  });

  it("exposes 8 built-in scene props, seeds vn_3d/rpg_3d starters, and validates glb assetId and scale", () => {
    expect(BUILTIN_SCENE_PROP_LIST).toHaveLength(8);
    const ids = new Set(BUILTIN_SCENE_PROP_LIST.map((p) => p.id));
    expect(ids.size).toBe(8);

    const vn = createNewProject({ title: "VN Props", genre: "vn_3d" });
    const rpg = createNewProject({ title: "RPG Props", genre: "rpg_3d" });
    const blank = createNewProject({ title: "Blank Props", genre: "blank" });

    expect(vn.scenes[0].props?.length).toBe(2);
    expect(rpg.scenes[0].props?.length).toBe(3);
    expect(rpg.scenes[0].props?.every((p) => p.solid === true)).toBe(true);
    expect(blank.scenes[0].props ?? []).toHaveLength(0);

    vn.scenes[0].props?.push({
      id: "prop_bad_glb",
      name: "GLB Roto",
      kind: "glb_asset",
      visible: true,
      position: [0, 0, 0],
      rotationDeg: [0, 0, 0],
      scale: [1, 0, -1],
      assetId: "missing_prop_glb"
    });
    const issues = validateProject(vn);
    expect(
      issues.some((i) => i.severity === "warning" && i.path === "$.scenes.scene_main.props.prop_bad_glb.assetId")
    ).toBe(true);
    expect(
      issues.some((i) => i.severity === "warning" && i.path === "$.scenes.scene_main.props.prop_bad_glb.scale")
    ).toBe(true);
  });

  it("builds valid triggers from all 5 prop interaction presets and warns on broken linkedPropId/set_prop_state", () => {
    expect(PROP_INTERACTION_PRESET_LIST).toHaveLength(5);

    const chestProp = {
      id: "p_chest",
      name: "Cofre Real",
      kind: "builtin_prop" as const,
      builtinProp: "chest" as const,
      visible: true,
      position: [1, 0, -2] as [number, number, number],
      rotationDeg: [0, 0, 0] as [number, number, number],
      scale: [1, 1, 1] as [number, number, number],
      solid: true
    };
    expect(getDefaultInteractionPresetForProp(chestProp)).toBe("open_chest");
    expect(getDefaultInteractionPresetForProp({ ...chestProp, builtinProp: "crystal" })).toBe(
      "heal_save_crystal"
    );
    expect(getDefaultInteractionPresetForProp({ ...chestProp, builtinProp: "portal" })).toBe(
      "portal_scene"
    );
    expect(getDefaultInteractionPresetForProp({ ...chestProp, builtinProp: "crate" })).toBe(
      "pickup_item"
    );
    expect(getDefaultInteractionPresetForProp({ ...chestProp, builtinProp: "table" })).toBe(
      "talk_inspect"
    );

    const proj = createNewProject({ title: "Prop Links", genre: "rpg_3d" });
    proj.scenes[0].props?.push(chestProp);
    for (const meta of PROP_INTERACTION_PRESET_LIST) {
      const trig = createTriggerForProp(chestProp, meta.id, {
        firstItemId: "pocion_vida",
        targetSceneId: "scene_main",
        firstDialogueId: "main_story"
      });
      expect(trig.linkedPropId).toBe("p_chest");
      expect(trig.position).toEqual([1, 0, -2]);
      proj.scenes[0].triggers?.push(trig);
    }
    expect(validateProject(proj).filter((i) => i.severity === "error")).toHaveLength(0);

    proj.scenes[0].triggers?.push({
      id: "trig_broken_link",
      name: "Link Roto",
      enabled: true,
      kind: "interact",
      position: [0, 0, 0],
      radius: 1.5,
      linkedPropId: "missing_prop_link",
      actions: [{ type: "set_prop_state", propId: "missing_prop_action", state: "open" }]
    });
    const issues = validateProject(proj);
    expect(
      issues.some(
        (i) =>
          i.severity === "warning" &&
          i.path === "$.scenes.scene_main.triggers.trig_broken_link.linkedPropId"
      )
    ).toBe(true);
    expect(
      issues.some(
        (i) =>
          i.severity === "warning" &&
          i.message.includes("missing_prop_action")
      )
    ).toBe(true);
  });

  it("interpolates {var} and {item:id} placeholders while preserving unknown tokens", () => {
    const out = interpolateGameText(
      "Oro: {oro}, Llaves: {item:llave_antigua}, Pociones: {item:pocion_x}, Activo: {flag}, Nombre: {heroe}, Desconocido: {nope}",
      { oro: 75, flag: true, heroe: "Hana" },
      { llave_antigua: 2 }
    );
    expect(out).toBe("Oro: 75, Llaves: 2, Pociones: 0, Activo: true, Nombre: Hana, Desconocido: {nope}");
    expect(interpolateGameText("Sin llaves aquí")).toBe("Sin llaves aquí");
  });

  it("round-trips say cam=/voice= attributes and @prop directive through VRMStory DSL and reports invalid syntax", () => {
    const dsl = `
Hana [happy] (wave): "Tienes {oro} de oro." cam=closeup voice=voice_hana_1
@prop prop_portal activated
`;
    const parsed = parseStoryDSL(dsl, "dlg_etapa8", "Etapa 8");
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.graph.nodes[0]).toMatchObject({
      type: "say",
      cameraPreset: "closeup",
      voiceAssetId: "voice_hana_1",
      text: "Tienes {oro} de oro."
    });
    expect(parsed.graph.nodes[1]).toMatchObject({
      type: "prop_state",
      propId: "prop_portal",
      state: "activated"
    });

    const serialized = serializeStoryDSL(parsed.graph);
    expect(serialized).toContain('cam=closeup voice=voice_hana_1');
    expect(serialized).toContain("@prop prop_portal activated");

    const reparsed = parseStoryDSL(serialized, "dlg_etapa8", "Etapa 8");
    expect(reparsed.errors).toHaveLength(0);
    expect(reparsed.graph.nodes).toHaveLength(2);

    const bad = parseStoryDSL(`
Hana [happy]: "Hola" cam=invalida
@prop prop_portal volar
`);
    expect(bad.errors).toHaveLength(2);
    expect(bad.errors[0].line).toBe(2);
    expect(bad.errors[1].line).toBe(3);
  });

  it("warns on missing voiceAssetId, prop_state.propId, trigger condition item, and scene activeDialogueId", () => {
    const proj = createNewProject({ title: "Warn Check", genre: "rpg_3d" });
    proj.scenes[0].activeDialogueId = "missing_active_dlg";
    proj.scenes[0].triggers?.push({
      id: "trig_bad_cond",
      name: "Condición Rota",
      enabled: true,
      kind: "interact",
      position: [0, 0, 0],
      radius: 1.5,
      conditions: [{ variable: "item:missing_cond_item", op: ">=", value: 1 }],
      actions: []
    });
    proj.dialogues[0].nodes.push(
      {
        id: "say_bad_voice",
        type: "say",
        speakerName: "Guía",
        voiceAssetId: "missing_voice_asset",
        text: "Prueba voz"
      },
      {
        id: "prop_bad_node",
        type: "prop_state",
        propId: "missing_dlg_prop",
        state: "open"
      }
    );

    const issues = validateProject(proj);
    expect(
      issues.some(
        (i) => i.severity === "warning" && i.path === "$.scenes.scene_main.activeDialogueId"
      )
    ).toBe(true);
    expect(
      issues.some(
        (i) =>
          i.severity === "warning" &&
          i.path === "$.scenes.scene_main.triggers.trig_bad_cond.conditions" &&
          i.message.includes("missing_cond_item")
      )
    ).toBe(true);
    expect(
      issues.some(
        (i) =>
          i.severity === "warning" &&
          i.path === "$.dialogues.main_story.say_bad_voice.voiceAssetId"
      )
    ).toBe(true);
    expect(
      issues.some(
        (i) =>
          i.severity === "warning" &&
          i.path === "$.dialogues.main_story.prop_bad_node.propId"
      )
    ).toBe(true);
  });

  it("creates default battle encounters, round-trips @battle DSL, and validates battle references", () => {
    const encounter = createDefaultBattleEncounter({ name: "Prueba", enemyName: "Slime" });
    expect(encounter.enemyMaxHp).toBeGreaterThan(0);
    expect(encounter.enemyAtk).toBeGreaterThan(0);
    expect(encounter.skills?.length).toBeGreaterThanOrEqual(2);
    expect(encounter.canFlee).toBe(true);

    const parsed = parseStoryDSL(
      `Guía [happy]: "En guardia."\n@battle battle_guardian\nGuía [relaxed]: "Bien hecho."`,
      "dlg_battle",
      "Batalla"
    );
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.graph.nodes[1]).toMatchObject({
      type: "battle",
      encounterId: "battle_guardian"
    });

    const serialized = serializeStoryDSL(parsed.graph);
    expect(serialized).toContain("@battle battle_guardian");
    const reparsed = parseStoryDSL(serialized, "dlg_battle", "Batalla");
    expect(reparsed.errors).toHaveLength(0);
    expect(reparsed.graph.nodes[1]).toMatchObject({
      type: "battle",
      encounterId: "battle_guardian"
    });

    const badDsl = parseStoryDSL(`Guía [neutral]: "Hola"\n@battle`);
    expect(badDsl.errors).toHaveLength(1);
    expect(badDsl.errors[0].line).toBe(2);

    const proj = createNewProject({ title: "Battle Validation", genre: "rpg_3d" });
    proj.battles?.push({
      id: "battle_bad",
      name: "Batalla Rota",
      enemyName: "Bug",
      enemyMaxHp: 0,
      enemyAtk: 10,
      enemyDef: 1,
      rewardExp: 10,
      rewardGold: 5,
      rewardItemId: "missing_reward_item"
    });
    proj.scenes[0].triggers?.push({
      id: "trig_bad_battle",
      name: "Trigger Roto",
      enabled: true,
      kind: "interact",
      position: [0, 0, 0],
      radius: 1.5,
      actions: [{ type: "start_battle", encounterId: "missing_battle_trig" }]
    });
    proj.events?.push({
      id: "ev_bad_battle",
      name: "Evento Roto",
      enabled: true,
      trigger: { type: "manual" },
      conditions: [],
      actions: [{ type: "start_battle", encounterId: "missing_battle_ev" }]
    });
    proj.dialogues[0].nodes.push({
      id: "dlg_bad_battle",
      type: "battle",
      encounterId: "missing_battle_dlg"
    });

    const issues = validateProject(proj);
    expect(
      issues.some((i) => i.severity === "error" && i.message.includes("missing_battle_trig"))
    ).toBe(true);
    expect(
      issues.some((i) => i.severity === "error" && i.message.includes("missing_battle_ev"))
    ).toBe(true);
    expect(
      issues.some((i) => i.severity === "error" && i.message.includes("missing_battle_dlg"))
    ).toBe(true);
    expect(
      issues.some((i) => i.severity === "warning" && i.path.includes("battle_bad.enemyMaxHp"))
    ).toBe(true);
    expect(
      issues.some((i) => i.severity === "warning" && i.path.includes("battle_bad.rewardItemId"))
    ).toBe(true);
  });
});
