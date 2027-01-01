import {
  DEFAULT_SHADER_OVERRIDE,
  DEFAULT_SPRING_PHYSICS,
  type AspectRatioPreset,
  type LightingPresetId,
  type ProjectGenre,
  type QualityPreset,
  type SceneProp,
  type StagePresetId,
  type VRMStageProject
} from "./types.js";
import {
  createDefaultNeuralBehavior,
  createFsmFromPreset,
  DEFAULT_PLAYER_SKILLS
} from "./presets.js";
import { createSampleProject, LIGHTING_PRESETS } from "./sampleProject.js";

export type ProjectTemplateId =
  | "vn_anime"
  | "third_person_explore"
  | "vrm_showcase"
  | "neural_ai_lab";

export interface NewProjectOptions {
  id?: string;
  title: string;
  author?: string;
  description?: string;
  genre: ProjectGenre;
  stagePreset?: StagePresetId;
  lightingPreset?: LightingPresetId;
  aspectRatio?: AspectRatioPreset;
  quality?: QualityPreset;
}

export function createProjectId(): string {
  return `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Creates a clean, production-ready project tailored to the chosen genre without demo clutter.
 */
export function createNewProject(options: NewProjectOptions): VRMStageProject {
  const now = new Date().toISOString();
  const id = options.id ?? createProjectId();
  const title = options.title.trim() || "Nuevo Proyecto";
  const author = options.author?.trim() || "Creador VRMStage";
  const genre = options.genre;

  const defaultStage: StagePresetId =
    options.stagePreset ??
    (genre === "blank"
      ? "minimal_grid"
      : genre === "vn_3d"
        ? "shrine_garden"
        : "cyber_plaza");
  const defaultLighting: LightingPresetId =
    options.lightingPreset ??
    (genre === "blank"
      ? "studio"
      : genre === "vn_3d"
        ? "anime_sunset"
        : "sunny_day");

  const sceneId = "scene_main";
  const commonScene = {
    id: sceneId,
    name: genre === "blank" ? "Escena 1" : genre === "vn_3d" ? "Escena Inicial" : "Zona Inicial",
    stagePreset: defaultStage,
    autoOptimizeEnvironment: true,
    lighting: {
      ...LIGHTING_PRESETS[defaultLighting],
      dynamicLights: []
    },
    postFx: {
      bloomEnabled: genre !== "blank",
      bloomStrength: genre === "blank" ? 0.15 : 0.24,
      bloomRadius: 0.4,
      bloomThreshold: 0.9,
      vignetteEnabled: false,
      vignetteIntensity: 0.25,
      exposure: 1.02
    },
    sceneParticles: genre === "vn_3d" ? ("sakura" as const) : ("none" as const),
    physics: {
      gravity: -9.81,
      wind: [0.35, 0, 0.25] as [number, number, number],
      windTurbulence: genre === "blank" ? 0 : 0.35,
      groundY: 0,
      stageRadius: genre === "rpg_3d" ? 12 : 7,
      colliders: []
    },
    initialCamera: {
      preset: genre === "rpg_3d" ? ("wide" as const) : ("medium" as const),
      targetCharacterId:
        genre === "vn_3d" ? "protagonista" : genre === "rpg_3d" ? "jugador" : undefined
    },
    cameraBookmarks: [],
    props: [] as SceneProp[],
    activeDialogueId: "main_story"
  };

  const baseProject: VRMStageProject = {
    schemaVersion: "1.0.0",
    meta: {
      id,
      genre,
      title,
      author,
      version: "0.1.0",
      description:
        options.description?.trim() ||
        (genre === "blank"
          ? "Proyecto 3D en blanco."
          : genre === "vn_3d"
            ? "Novela visual 3D."
            : "Aventura RPG 3D en tercera persona."),
      createdAt: now,
      updatedAt: now
    },
    renderSettings: {
      aspectRatio: options.aspectRatio ?? "free",
      resolution: "1080p",
      quality: options.quality ?? "high",
      antialias: true,
      maxPixelRatio: 2
    },
    assets: [],
    activeSceneId: sceneId,
    scenes: [
      {
        ...commonScene,
        characters: [],
        triggers: []
      }
    ],
    dialogues: [
      {
        id: "main_story",
        name: "Guion Principal",
        nodes: []
      }
    ],
    cinematics: [
      {
        id: "cine_main",
        name: "Secuencia Principal",
        steps: []
      }
    ],
    variables: {},
    quests: [],
    events: [],
    items: [],
    startingInventory: {},
    stateMachines: [],
    neuralBehaviors: [],
    gameUi:
      genre === "vn_3d"
        ? {
            themePreset: "sakura_vn",
            accentColor: "#f472b6",
            dialogueLayout: "bottom",
            dialogueOpacity: 0.88,
            textSpeed: "normal",
            titleSubtitle: "Novela Visual 3D",
            startButtonLabel: "Iniciar Historia",
            showTitleAuthor: true
          }
        : genre === "rpg_3d"
          ? {
              themePreset: "rpg_gold",
              accentColor: "#f59e0b",
              dialogueLayout: "floating",
              dialogueOpacity: 0.86,
              textSpeed: "normal",
              titleSubtitle: "Aventura RPG 3D",
              startButtonLabel: "Iniciar Aventura",
              showTitleAuthor: true
            }
          : {
              themePreset: "midnight_glass",
              accentColor: "#38bdf8",
              dialogueLayout: "bottom",
              dialogueOpacity: 0.86,
              textSpeed: "normal",
              titleSubtitle: "",
              startButtonLabel: "Jugar",
              showTitleAuthor: true
            }
  };

  if (genre === "vn_3d") {
    baseProject.scenes[0].characters = [
      {
        id: "protagonista",
        name: "Protagonista",
        assetId: "builtin:demo-humanoid",
        position: [0, 0, 0],
        rotationYDeg: 0,
        scale: 1,
        expression: "neutral",
        expressionWeights: {},
        customExpressions: [],
        animation: "idle",
        controllerMode: "vn_stage",
        shaderOverride: { ...DEFAULT_SHADER_OVERRIDE },
        attachments: [],
        springBoneWindScale: 1,
        lookAtCamera: true
      }
    ];
    baseProject.scenes[0].cameraBookmarks = [
      {
        id: "cam_medio",
        name: "Plano Medio",
        shot: { preset: "medium", targetCharacterId: "protagonista" }
      },
      {
        id: "cam_rostro",
        name: "Primer Plano",
        shot: { preset: "closeup", targetCharacterId: "protagonista" }
      }
    ];
    baseProject.dialogues = [
      {
        id: "main_story",
        name: "Guion Principal",
        nodes: [
          {
            id: "node_start",
            type: "say",
            speakerId: "protagonista",
            speakerName: "Protagonista",
            expression: "neutral",
            animation: "idle",
            cameraPreset: "medium",
            text: "Escena inicial de tu novela visual. Edita este guion o añade nuevas ramas en Diálogos."
          },
          {
            id: "choice_inicio",
            type: "choice",
            prompt: "¿Cómo quieres saludar?",
            choices: [
              {
                id: "choice_inicio_opt_1",
                label: "Saludar con entusiasmo",
                setVars: [{ variable: "afinidad", op: "add", value: 1 }],
                targetNodeId: "node_respuesta"
              },
              {
                id: "choice_inicio_opt_2",
                label: "Observar en silencio",
                targetNodeId: "node_respuesta"
              }
            ]
          },
          {
            id: "node_respuesta",
            type: "say",
            speakerId: "protagonista",
            speakerName: "Protagonista",
            expression: "happy",
            animation: "wave",
            cameraPreset: "closeup",
            text: "¡Qué bien! Tu afinidad actual es {afinidad}. Puedes añadir más guiones, voces y ramas en el panel Diálogos."
          }
        ]
      }
    ];
    baseProject.scenes[0].props = [
      {
        id: "prop_farol",
        name: "Farol del Santuario",
        kind: "builtin_prop",
        builtinProp: "lantern",
        visible: true,
        position: [-2.1, 0, -1.2],
        rotationDeg: [0, 18, 0],
        scale: [1, 1, 1],
        color: "#fbbf24",
        solid: false
      },
      {
        id: "prop_sakura",
        name: "Árbol Sakura",
        kind: "builtin_prop",
        builtinProp: "tree_sakura",
        visible: true,
        position: [2.6, 0, -2.0],
        rotationDeg: [0, -20, 0],
        scale: [1, 1, 1],
        color: "#f472b6",
        solid: false
      }
    ];
    baseProject.variables = { afinidad: 0 };
    return baseProject;
  }

  if (genre === "rpg_3d") {
    baseProject.scenes[0].characters = [
      {
        id: "jugador",
        name: "Jugador",
        assetId: "builtin:demo-humanoid",
        position: [0, 0, 1.8],
        rotationYDeg: 180,
        scale: 1,
        expression: "neutral",
        expressionWeights: {},
        customExpressions: [],
        animation: "idle",
        controllerMode: "third_person",
        shaderOverride: { ...DEFAULT_SHADER_OVERRIDE },
        attachments: [],
        springBoneWindScale: 1,
        lookAtCamera: false
      },
      {
        id: "npc_guia",
        name: "Guía",
        assetId: "builtin:demo-humanoid",
        position: [-1.4, 0, -1.0],
        rotationYDeg: 25,
        scale: 1,
        expression: "happy",
        expressionWeights: {},
        customExpressions: [],
        animation: "idle",
        controllerMode: "vn_stage",
        shaderOverride: { ...DEFAULT_SHADER_OVERRIDE },
        attachments: [],
        springBoneWindScale: 1,
        lookAtCamera: true
      }
    ];
    baseProject.scenes[0].cameraBookmarks = [
      {
        id: "cam_general",
        name: "Vista General",
        shot: { preset: "wide", targetCharacterId: "jugador" }
      },
      {
        id: "cam_guia",
        name: "Enfoque Guía",
        shot: { preset: "medium", targetCharacterId: "npc_guia" }
      }
    ];
    baseProject.variables = {
      hp: 100,
      maxHp: 100,
      mp: 40,
      atk: 14,
      def: 5,
      oro: 50,
      nivel: 1,
      exp: 0
    };
    baseProject.items = [
      {
        id: "pocion_vida",
        name: "Poción de Vida",
        description: "Restaura 30 puntos de salud (HP).",
        kind: "consumable",
        stackable: true,
        maxStack: 99,
        statEffects: [{ variable: "hp", op: "add", value: 30 }]
      },
      {
        id: "llave_antigua",
        name: "Llave Antigua",
        description: "Llave especial para desbloquear zonas o eventos.",
        kind: "key",
        stackable: true,
        maxStack: 10
      },
      {
        id: "espada_novato",
        name: "Espada de Aprendiz",
        description: "Hoja ligera que aumenta tu ataque (+6 ATK).",
        kind: "equipment",
        stackable: false,
        maxStack: 1,
        atkBonus: 6
      }
    ];
    baseProject.startingInventory = {
      pocion_vida: 2,
      espada_novato: 1
    };
    baseProject.startingEquippedItems = ["espada_novato"];
    baseProject.battles = [
      {
        id: "battle_guardian",
        name: "Combate de Práctica",
        enemyCharacterId: "npc_guia",
        enemyName: "Guía (Práctica)",
        enemyMaxHp: 75,
        enemyAtk: 12,
        enemyDef: 3,
        canFlee: true,
        rewardExp: 65,
        rewardGold: 40,
        rewardItemId: "pocion_vida",
        rewardItemQty: 1,
        skills: DEFAULT_PLAYER_SKILLS.map((s) => ({ ...s }))
      }
    ];
    baseProject.scenes[0].triggers = [
      {
        id: "trig_guia",
        name: "Hablar con Guía",
        enabled: true,
        once: false,
        kind: "interact",
        position: [-1.4, 0, -1.0],
        radius: 1.9,
        promptLabel: "Hablar con el Guía",
        color: "#f59e0b",
        actions: [
          { type: "complete_objective", questId: "quest_inicio", objectiveId: "obj_hablar_guia" },
          { type: "start_dialogue", dialogueId: "main_story" }
        ]
      },
      {
        id: "trig_cofre",
        name: "Abrir Cofre del Tesoro",
        enabled: true,
        once: true,
        kind: "interact",
        position: [2.4, 0, -0.8],
        radius: 1.85,
        promptLabel: "Abrir Cofre del Tesoro",
        color: "#f59e0b",
        linkedPropId: "prop_cofre",
        actions: [
          { type: "set_prop_state", propId: "prop_cofre", state: "open" },
          { type: "play_sfx", sfx: "quest_complete" },
          { type: "give_item", itemId: "llave_antigua", quantity: 1 },
          { type: "set_var", variable: "oro", op: "add", value: 25 },
          { type: "complete_objective", questId: "quest_inicio", objectiveId: "obj_abrir_cofre" },
          { type: "notify", message: "¡Encontraste una Llave Antigua y 25 de Oro!" }
        ]
      },
      {
        id: "trig_cristal",
        name: "Cristal de Curación y Guardado",
        enabled: true,
        once: false,
        kind: "interact",
        position: [0.4, 0, -3.2],
        radius: 2.0,
        promptLabel: "Curar y Guardar (Cristal Rúnico)",
        color: "#38bdf8",
        linkedPropId: "prop_cristal",
        actions: [
          { type: "set_prop_state", propId: "prop_cristal", state: "activated" },
          { type: "set_var", variable: "hp", op: "set", value: 100 },
          { type: "set_var", variable: "mp", op: "set", value: 40 },
          { type: "play_sfx", sfx: "magic_sparkle" },
          { type: "quick_save", slotId: "slot_1" },
          { type: "notify", message: "HP/MP restaurados y partida guardada (Ranura 1)." }
        ]
      },
      {
        id: "trig_portal",
        name: "Activar Portal Sellado",
        enabled: true,
        once: true,
        kind: "interact",
        position: [-2.6, 0, -2.8],
        radius: 2.0,
        promptLabel: "Activar Portal Sellado",
        color: "#a855f7",
        linkedPropId: "prop_portal",
        conditions: [{ variable: "item:llave_antigua", op: ">=", value: 1 }],
        lockedMessage: "Portal sellado. Necesitas la Llave Antigua del cofre ({item:llave_antigua}/1).",
        actions: [
          { type: "set_prop_state", propId: "prop_portal", state: "activated" },
          { type: "remove_item", itemId: "llave_antigua", quantity: 1 },
          { type: "play_sfx", sfx: "magic_sparkle" },
          { type: "complete_objective", questId: "quest_inicio", objectiveId: "obj_activar_portal" },
          { type: "start_dialogue", dialogueId: "dlg_portal" }
        ]
      }
    ];
    baseProject.quests = [
      {
        id: "quest_inicio",
        title: "Explorar la zona",
        description: "Acércate al Guía para comenzar tu aventura.",
        status: "active",
        autoStart: true,
        objectives: [
          {
            id: "obj_hablar_guia",
            label: "Hablar con el Guía",
            completed: false
          },
          {
            id: "obj_abrir_cofre",
            label: "Abrir el Cofre del Tesoro",
            completed: false
          },
          {
            id: "obj_activar_portal",
            label: "Desbloquear el Portal Sellado",
            completed: false
          }
        ]
      }
    ];
    baseProject.dialogues = [
      {
        id: "main_story",
        name: "Diálogo del Guía",
        nodes: [
          {
            id: "npc_1",
            type: "say",
            speakerId: "npc_guia",
            speakerName: "Guía",
            expression: "happy",
            animation: "wave",
            cameraPreset: "medium",
            text: "Veo que empiezas tu viaje con {oro} de oro. Todo está listo para tu RPG 3D."
          },
          {
            id: "npc_2",
            type: "say",
            speakerId: "npc_guia",
            speakerName: "Guía",
            expression: "relaxed",
            animation: "talk",
            cameraPreset: "closeup",
            text: "Abre el Cofre del Tesoro para conseguir la Llave Antigua y desbloquear el Portal Sellado."
          },
          {
            id: "choice_guia",
            type: "choice",
            prompt: "¿Quieres practicar combate 3D ahora?",
            choices: [
              {
                id: "choice_guia_battle",
                label: "Entrenar en Combate 3D",
                targetNodeId: "node_batalla_practica"
              },
              {
                id: "choice_guia_explore",
                label: "Seguir explorando",
                switchMode: "third_person"
              }
            ]
          },
          {
            id: "node_batalla_practica",
            type: "battle",
            encounterId: "battle_guardian"
          },
          {
            id: "npc_post_batalla",
            type: "say",
            speakerId: "npc_guia",
            speakerName: "Guía",
            expression: "happy",
            animation: "wave",
            cameraPreset: "medium",
            text: "¡Buen combate! Ahora tienes {oro} de oro y nivel {nivel}. Explora el cofre y el portal."
          }
        ]
      },
      {
        id: "dlg_portal",
        name: "Portal Activado",
        nodes: [
          {
            id: "portal_1",
            type: "say",
            speakerId: "npc_guia",
            speakerName: "Guía",
            expression: "surprised",
            animation: "happy_jump",
            cameraPreset: "closeup",
            text: "¡El Portal Sellado ha despertado! Llevas {oro} de oro listo para la siguiente zona."
          }
        ]
      }
    ];
    baseProject.events = [
      {
        id: "ev_saludo_guia",
        name: "Encuentro con el Guía",
        enabled: true,
        once: true,
        trigger: {
          type: "on_proximity",
          characterId: "jugador",
          targetCharacterId: "npc_guia",
          radius: 2.1
        },
        conditions: [],
        actions: [
          { type: "notify", message: "Has encontrado al Guía." },
          { type: "set_anim", characterId: "npc_guia", animation: "wave", expression: "happy" }
        ]
      }
    ];
    baseProject.scenes[0].props = [
      {
        id: "prop_cofre",
        name: "Cofre del Tesoro",
        kind: "builtin_prop",
        builtinProp: "chest",
        visible: true,
        position: [2.4, 0, -0.8],
        rotationDeg: [0, -25, 0],
        scale: [1, 1, 1],
        color: "#b45309",
        solid: true
      },
      {
        id: "prop_cristal",
        name: "Cristal Rúnico",
        kind: "builtin_prop",
        builtinProp: "crystal",
        visible: true,
        position: [0.4, 0, -3.2],
        rotationDeg: [0, 0, 0],
        scale: [1, 1, 1],
        color: "#38bdf8",
        solid: true
      },
      {
        id: "prop_portal",
        name: "Portal Sellado",
        kind: "builtin_prop",
        builtinProp: "portal",
        visible: true,
        position: [-2.6, 0, -2.8],
        rotationDeg: [0, 30, 0],
        scale: [1, 1, 1],
        color: "#a855f7",
        solid: true
      }
    ];
    baseProject.stateMachines = [createFsmFromPreset("friendly_npc", "npc_guia")];
    return baseProject;
  }

  return baseProject;
}

export interface ProjectTemplateMeta {
  id: ProjectTemplateId;
  name: string;
  tagline: string;
  description: string;
  accent: "sky" | "emerald" | "indigo" | "fuchsia";
  highlights: string[];
}

export const PROJECT_TEMPLATES: ProjectTemplateMeta[] = [
  {
    id: "vn_anime",
    name: "Novela Visual 3D Anime",
    tagline: "Escenario Jardín Torii · Atardecer · Sakura",
    description:
      "Historia interactiva ramificada con Hana y Sora, afinidad, misión inicial y cinemática de apertura lista para jugar.",
    accent: "sky",
    highlights: ["Jardín Torii + Sakura", "Diálogo ramificado", "Afinidad y misión", "Cinemática intro"]
  },
  {
    id: "third_person_explore",
    name: "Exploración 3ª Persona",
    tagline: "Control WASD · NPC Guardia · Evento de proximidad",
    description:
      "Controla a Hana en 3ª persona por Plaza Cyber mientras Sora patrulla con una FSM y reacciona al acercarte.",
    accent: "emerald",
    highlights: ["Hana en modo 3ª persona", "FSM Guardia Patrulla", "Trigger de proximidad", "Misión de exploración"]
  },
  {
    id: "vrm_showcase",
    name: "Estudio Showcase VRM",
    tagline: "Ciclorama · 3 puntos de luz · Accesorios con shader",
    description:
      "Estudio fotográfico limpio con Hana equipada con Halo, Alas y Orbe (Rim Glow / Holograma) y cinemática lista para grabar a WebM.",
    accent: "indigo",
    highlights: ["Estudio Foto + 3 puntos", "Halo, Alas y Orbe", "Shaders Rim/Holograma", "Toma showcase 360°"]
  },
  {
    id: "neural_ai_lab",
    name: "Laboratorio IA Neuronal",
    tagline: "Noche Neón · FSM Híbrida · Tiny MLP en vivo",
    description:
      "Entorno experimental con red neuronal Tiny MLP (6→6→4) activa sobre Sora y telemetría de decisiones en tiempo real.",
    accent: "fuchsia",
    highlights: ["Noche Neón + Bloom", "FSM Neural Hybrid", "Tiny MLP Curious", "Eventos y variables"]
  }
];

export function createProjectFromTemplate(id: ProjectTemplateId): VRMStageProject {
  const base = createSampleProject();
  const now = new Date().toISOString();
  const templateGenre: ProjectGenre =
    id === "third_person_explore" || id === "neural_ai_lab" ? "rpg_3d" : "vn_3d";
  base.meta = {
    ...base.meta,
    id: createProjectId(),
    genre: templateGenre,
    createdAt: now,
    updatedAt: now
  };
  const scene = base.scenes[0];

  switch (id) {
    case "vn_anime": {
      base.meta = {
        ...base.meta,
        title: "Novela Visual Anime 3D",
        description: "Escena de novela visual en Jardín Torii al atardecer con pétalos sakura."
      };
      scene.name = "Jardín Torii";
      scene.stagePreset = "shrine_garden";
      scene.sceneParticles = "sakura";
      scene.lighting = {
        ...LIGHTING_PRESETS.anime_sunset,
        dynamicLights: scene.lighting.dynamicLights
      };
      scene.characters[0].controllerMode = "vn_stage";
      scene.characters[1].controllerMode = "vn_stage";
      return base;
    }

    case "third_person_explore": {
      base.meta = {
        ...base.meta,
        title: "Exploración Cyber 3ª Persona",
        description: "Demo explorable con WASD + Shift + Espacio y NPC con FSM de patrulla."
      };
      scene.name = "Plaza Cyber";
      scene.stagePreset = "cyber_plaza";
      scene.sceneParticles = "dust";
      scene.lighting = {
        ...LIGHTING_PRESETS.sunny_day,
        dynamicLights: [
          {
            id: "dlight_explore",
            name: "Baliza Central",
            enabled: true,
            kind: "point",
            position: [0, 2.2, -1.5],
            color: "#38bdf8",
            intensity: 2.0,
            distance: 9
          }
        ]
      };
      scene.characters[0].position = [0, 0, 1.8];
      scene.characters[0].controllerMode = "third_person";
      scene.characters[1].position = [-1.4, 0, -1.2];
      scene.characters[1].controllerMode = "vn_stage";

      base.stateMachines = [createFsmFromPreset("guard_patrol", "sora")];
      base.neuralBehaviors = [createDefaultNeuralBehavior("sora", "curious_companion")];
      base.events = [
        {
          id: "ev_meet_sora",
          name: "Encuentro con Sora",
          enabled: true,
          once: true,
          trigger: {
            type: "on_proximity",
            characterId: "hana",
            targetCharacterId: "sora",
            radius: 2.0
          },
          conditions: [],
          actions: [
            { type: "notify", message: "¡Te acercaste a Sora! Misión actualizada." },
            { type: "set_anim", characterId: "sora", animation: "wave", expression: "happy" }
          ]
        }
      ];
      return base;
    }

    case "vrm_showcase": {
      base.meta = {
        ...base.meta,
        title: "Showcase Estudio VRM",
        description: "Estudio fotográfico para presumir tu avatar VRM, accesorios y shaders."
      };
      scene.name = "Estudio Ciclorama";
      scene.stagePreset = "studio_cyclorama";
      scene.sceneParticles = "none";
      scene.lighting = {
        ...LIGHTING_PRESETS.studio,
        dynamicLights: [
          {
            id: "dlight_rim_l",
            name: "Contra Izquierda",
            enabled: true,
            kind: "point",
            position: [-2.2, 2.0, -1.2],
            color: "#38bdf8",
            intensity: 2.6,
            distance: 7
          },
          {
            id: "dlight_rim_r",
            name: "Contra Derecha",
            enabled: true,
            kind: "point",
            position: [2.2, 1.8, -1.0],
            color: "#c084fc",
            intensity: 2.2,
            distance: 7
          }
        ]
      };
      const hana = {
        ...scene.characters[0],
        position: [0, 0, 0] as [number, number, number],
        rotationYDeg: 0,
        controllerMode: "vn_stage" as const,
        attachments: [
          scene.characters[0].attachments[0],
          {
            id: "att_wings_showcase",
            name: "Alas Estilizadas",
            bone: "chest" as const,
            kind: "builtin_prop" as const,
            builtinProp: "wings" as const,
            visible: true,
            position: [0, 0.08, -0.15] as [number, number, number],
            rotationDeg: [0, 0, 0] as [number, number, number],
            scale: [1, 1, 1] as [number, number, number],
            shaderOverride: {
              ...DEFAULT_SHADER_OVERRIDE,
              preset: "rim_glow" as const,
              color: "#38bdf8",
              secondaryColor: "#e879f9",
              intensity: 1.5
            },
            physics: {
              ...DEFAULT_SPRING_PHYSICS,
              enabled: true,
              stiffness: 14,
              damping: 3.5,
              windScale: 0.6
            }
          },
          {
            id: "att_orb_showcase",
            name: "Orbe Holográfico",
            bone: "leftShoulder" as const,
            kind: "builtin_prop" as const,
            builtinProp: "floating_orb" as const,
            visible: true,
            position: [-0.32, 0.26, -0.05] as [number, number, number],
            rotationDeg: [0, 0, 0] as [number, number, number],
            scale: [1.1, 1.1, 1.1] as [number, number, number],
            shaderOverride: {
              ...DEFAULT_SHADER_OVERRIDE,
              preset: "hologram" as const,
              color: "#22d3ee",
              secondaryColor: "#818cf8",
              intensity: 1.4
            }
          }
        ]
      };
      scene.characters = [hana];
      base.stateMachines = [];
      base.neuralBehaviors = [];
      base.events = [];
      base.quests = [];
      base.dialogues = [
        {
          id: "main_story",
          name: "Presentación Showcase",
          nodes: [
            {
              id: "show_1",
              type: "say",
              speakerId: "hana",
              speakerName: "Hana",
              expression: "happy",
              animation: "wave",
              text: "¡Bienvenido al Estudio Showcase VRM! Usa el gizmo 3D (W/E/R) o edita mis accesorios con shaders."
            },
            {
              id: "show_choice",
              type: "choice",
              choices: [
                {
                  id: "opt_run_showcase",
                  label: "Reproducir Showcase 360°",
                  targetCinematicId: "cin_showcase"
                },
                {
                  id: "opt_close",
                  label: "Seguir editando en el estudio"
                }
              ]
            }
          ]
        }
      ];
      base.cinematics = [
        {
          id: "cin_showcase",
          name: "Showcase 360° Avatar",
          steps: [
            {
              id: "sh_1",
              label: "Plano General Estudio",
              type: "camera",
              durationSec: 1.6,
              camera: { preset: "wide", targetCharacterId: "hana" },
              easing: "easeInOut"
            },
            {
              id: "sh_2",
              label: "Saludo + Sonrisa",
              type: "animation",
              durationSec: 1.5,
              characterId: "hana",
              animation: "wave",
              expression: "happy",
              parallel: true
            },
            {
              id: "sh_3",
              label: "Primer Plano Rostro",
              type: "camera",
              durationSec: 1.8,
              camera: { preset: "closeup", targetCharacterId: "hana" },
              easing: "easeInOut"
            }
          ]
        }
      ];
      return base;
    }

    case "neural_ai_lab": {
      base.meta = {
        ...base.meta,
        title: "Laboratorio IA Neuronal",
        description: "Escenario nocturno con FSM híbrida y Tiny MLP 6→6→4 en tiempo real."
      };
      scene.name = "Lab Neón IA";
      scene.stagePreset = "cyber_plaza";
      scene.sceneParticles = "dust";
      scene.lighting = {
        ...LIGHTING_PRESETS.neon_night,
        dynamicLights: [
          {
            id: "dlight_nn_cyan",
            name: "Foco Cyan",
            enabled: true,
            kind: "point",
            position: [-1.8, 1.8, 1.2],
            color: "#22d3ee",
            intensity: 2.8,
            distance: 9
          },
          {
            id: "dlight_nn_pink",
            name: "Foco Magenta",
            enabled: true,
            kind: "point",
            position: [1.8, 1.6, -1.0],
            color: "#e879f9",
            intensity: 2.5,
            distance: 9
          }
        ]
      };
      scene.postFx = {
        ...scene.postFx,
        bloomEnabled: true,
        bloomStrength: 0.34,
        bloomThreshold: 0.88
      };
      const nn = createDefaultNeuralBehavior("sora", "curious_companion");
      nn.enabled = true;
      base.neuralBehaviors = [nn];
      base.stateMachines = [createFsmFromPreset("neural_hybrid", "sora", nn.id)];
      return base;
    }
  }
}
