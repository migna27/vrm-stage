import {
  DEFAULT_GAME_UI_CONFIG,
  type BattleEncounterDefinition,
  type BattleSkillDefinition,
  type BuiltinScenePropId,
  type FsmPresetId,
  type GameTextSpeed,
  type GameUiConfig,
  type GameUiThemePreset,
  type NeuralBehaviorConfig,
  type ProjectGenre,
  type SceneProp,
  type SceneTrigger,
  type StateMachineDefinition,
  type TinyMlpPresetId,
  type TinyMlpWeights,
  type Vec3
} from "./types.js";

export interface FsmPresetMeta {
  id: Exclude<FsmPresetId, "custom">;
  label: string;
  description: string;
}

export const FSM_PRESET_META: FsmPresetMeta[] = [
  {
    id: "friendly_npc",
    label: "NPC Amigable",
    description: "Espera tranquilo, saluda al acercarte, conversa y vuelve a reposo si te alejas."
  },
  {
    id: "guard_patrol",
    label: "Patrulla Guardia",
    description: "Recorre 3 puntos del escenario, vigila y entra en alerta si el jugador se acerca."
  },
  {
    id: "companion_follow",
    label: "Compañero Seguidor",
    description: "Sigue al personaje principal manteniendo una distancia cómoda."
  },
  {
    id: "stage_performer",
    label: "Artista Escenario",
    description: "Alterna poses, saludos y saltos alegres en bucle por temporizador."
  },
  {
    id: "neural_hybrid",
    label: "Híbrido Neuronal",
    description: "Delega sus decisiones (reposo, acercarse, saludar, huir) a una red neuronal pequeña."
  }
];

export const NEURAL_PRESET_META: {
  id: TinyMlpPresetId;
  label: string;
  description: string;
}[] = [
  {
    id: "curious_companion",
    label: "Compañero Curioso",
    description: "Se acerca cuando estás lejos, saluda de cerca y se anima en ambientes neón/noche."
  },
  {
    id: "shy_npc",
    label: "NPC Tímido",
    description: "Mantiene distancia si te acercas demasiado sin afinidad, y saluda si le tienes confianza."
  },
  {
    id: "energetic_performer",
    label: "Artista Energético",
    description: "Prioriza saludos y movimiento activo al ritmo del tiempo y el escenario."
  }
];

/**
 * 6 sensory inputs -> 6 hidden (tanh) -> 4 action logits:
 * Inputs: [distNorm, playerSpeedNorm, isNight, waveSin, affinityNorm, energyCos]
 * Outputs: [0: idle, 1: approach, 2: wave, 3: flee]
 */
export const TINY_MLP_PRESETS: Record<TinyMlpPresetId, TinyMlpWeights> = {
  curious_companion: {
    inputSize: 6,
    hiddenSize: 6,
    outputSize: 4,
    w1: [
      [1.8, 0.2, 0.4, 0.3, 0.8, 0.2],
      [-1.9, 0.1, 0.2, 0.4, 1.1, 0.3],
      [0.4, 0.5, 1.2, 0.8, 0.6, 0.4],
      [-0.5, 0.9, -0.3, -0.2, -1.4, -0.2],
      [0.2, -0.4, 0.3, 1.1, 0.3, 0.9],
      [-0.8, 0.2, 0.5, -0.6, 0.5, -0.5]
    ],
    b1: [-0.35, 0.65, -0.2, -0.55, 0.1, 0.15],
    w2: [
      [-0.8, -0.5, -0.4, -0.3, 0.6, 1.1],
      [1.9, -1.1, 0.5, -0.6, 0.2, -0.4],
      [-0.6, 1.8, 0.7, -0.4, 0.5, 0.2],
      [-0.9, -0.6, -0.4, 1.6, -0.4, -0.2]
    ],
    b2: [0.1, 0.25, 0.2, -0.55]
  },
  shy_npc: {
    inputSize: 6,
    hiddenSize: 6,
    outputSize: 4,
    w1: [
      [-2.1, 0.7, 0.3, 0.0, -1.3, 0.0],
      [1.2, -0.3, -0.2, 0.3, 0.4, 0.4],
      [-0.9, 0.2, 0.2, 0.6, 1.7, 0.2],
      [1.1, 0.1, -0.4, -0.5, 0.9, 0.3],
      [-0.4, 0.8, 0.8, 0.2, -0.8, -0.3],
      [0.2, -0.5, -0.2, 0.8, 0.3, 0.7]
    ],
    b1: [0.55, 0.1, -0.35, -0.15, 0.2, 0.0],
    w2: [
      [-0.4, 1.3, -0.3, 0.2, -0.2, 0.7],
      [-1.0, -0.2, 0.8, 1.1, -0.6, 0.1],
      [-0.9, -0.4, 1.9, 0.3, -0.5, 0.4],
      [2.1, -0.9, -1.1, -0.5, 0.9, -0.4]
    ],
    b2: [0.25, -0.45, -0.15, 0.2]
  },
  energetic_performer: {
    inputSize: 6,
    hiddenSize: 6,
    outputSize: 4,
    w1: [
      [0.9, 0.5, 1.0, 1.3, 0.5, 0.7],
      [-0.8, 0.6, 0.8, -1.2, 0.7, 0.9],
      [1.4, 0.2, 0.6, 0.4, 0.6, -0.5],
      [0.2, 0.9, 0.7, 0.5, 0.4, 1.2],
      [-0.5, -0.2, -0.6, 0.9, -0.8, -0.6],
      [0.3, 0.4, 0.9, -0.7, 0.9, 0.6]
    ],
    b1: [0.1, 0.1, -0.15, 0.2, -0.4, 0.1],
    w2: [
      [-0.7, -0.5, -0.4, -0.5, 0.9, -0.2],
      [0.9, 0.3, 1.5, 0.4, -0.3, 0.2],
      [1.1, 1.3, -0.3, 1.4, -0.4, 1.0],
      [-0.9, -0.7, -0.5, -0.6, 0.7, -0.5]
    ],
    b2: [-0.25, 0.15, 0.6, -0.9]
  }
};

export function createDefaultNeuralBehavior(
  characterId: string,
  preset: TinyMlpPresetId = "curious_companion"
): NeuralBehaviorConfig {
  const meta = NEURAL_PRESET_META.find((m) => m.id === preset) ?? NEURAL_PRESET_META[0];
  return {
    id: `nn_${characterId}`,
    name: `IA ${meta.label}`,
    characterId,
    enabled: true,
    backend: "builtin_mlp",
    mlpPreset: preset,
    inputName: "input",
    outputName: "logits",
    inputSize: 6,
    actionLabels: ["idle", "approach", "wave", "flee"],
    decisionIntervalSec: 0.75,
    temperature: 0.9
  };
}

export function createFsmFromPreset(
  preset: Exclude<FsmPresetId, "custom">,
  characterId: string,
  neuralBehaviorId?: string
): StateMachineDefinition {
  const id = `fsm_${characterId}`;
  switch (preset) {
    case "friendly_npc":
      return {
        id,
        name: "NPC Amigable",
        characterId,
        enabled: true,
        preset,
        initialStateId: "idle",
        states: [
          {
            id: "idle",
            name: "Reposo",
            behavior: "idle",
            animation: "idle",
            expression: "relaxed"
          },
          {
            id: "greet",
            name: "Saludando",
            behavior: "emote",
            animation: "wave",
            expression: "happy"
          },
          {
            id: "chat",
            name: "Conversando",
            behavior: "interact",
            animation: "talk",
            expression: "happy"
          }
        ],
        transitions: [
          {
            id: "tr_approach",
            fromStateId: "idle",
            toStateId: "greet",
            trigger: { type: "player_distance", op: "<", distance: 2.6 }
          },
          {
            id: "tr_greet_done",
            fromStateId: "greet",
            toStateId: "chat",
            trigger: { type: "timer", seconds: 2.4 }
          },
          {
            id: "tr_leave",
            fromStateId: "chat",
            toStateId: "idle",
            trigger: { type: "player_distance", op: ">", distance: 3.8 }
          }
        ]
      };

    case "guard_patrol":
      return {
        id,
        name: "Patrulla Guardia",
        characterId,
        enabled: true,
        preset,
        initialStateId: "patrol",
        states: [
          {
            id: "patrol",
            name: "Patrullando",
            behavior: "patrol",
            animation: "walk",
            expression: "neutral",
            speed: 1.5,
            waypoints: [
              [-2.2, 0, -1.2],
              [2.2, 0, -1.4],
              [0, 0, -2.8]
            ]
          },
          {
            id: "watch",
            name: "Vigilando",
            behavior: "idle",
            animation: "idle",
            expression: "neutral"
          },
          {
            id: "alert",
            name: "¡Alerta!",
            behavior: "emote",
            animation: "dramatic_pose",
            expression: "surprised"
          }
        ],
        transitions: [
          {
            id: "tr_stop",
            fromStateId: "patrol",
            toStateId: "watch",
            trigger: { type: "timer", seconds: 5.0 }
          },
          {
            id: "tr_resume",
            fromStateId: "watch",
            toStateId: "patrol",
            trigger: { type: "timer", seconds: 2.5 }
          },
          {
            id: "tr_alert",
            fromStateId: "*",
            toStateId: "alert",
            trigger: { type: "player_distance", op: "<", distance: 2.1 }
          },
          {
            id: "tr_clear",
            fromStateId: "alert",
            toStateId: "patrol",
            trigger: { type: "player_distance", op: ">", distance: 3.5 }
          }
        ]
      };

    case "companion_follow":
      return {
        id,
        name: "Compañero Seguidor",
        characterId,
        enabled: true,
        preset,
        initialStateId: "follow",
        states: [
          {
            id: "follow",
            name: "Siguiendo",
            behavior: "approach_player",
            animation: "walk",
            expression: "happy",
            speed: 2.0
          },
          {
            id: "wait",
            name: "A tu lado",
            behavior: "idle",
            animation: "idle",
            expression: "relaxed"
          }
        ],
        transitions: [
          {
            id: "tr_close",
            fromStateId: "follow",
            toStateId: "wait",
            trigger: { type: "player_distance", op: "<", distance: 1.65 }
          },
          {
            id: "tr_far",
            fromStateId: "wait",
            toStateId: "follow",
            trigger: { type: "player_distance", op: ">", distance: 2.5 }
          }
        ]
      };

    case "stage_performer":
      return {
        id,
        name: "Artista Escenario",
        characterId,
        enabled: true,
        preset,
        initialStateId: "wave",
        states: [
          { id: "wave", name: "Saludo", behavior: "emote", animation: "wave", expression: "happy" },
          {
            id: "pose",
            name: "Pose Épica",
            behavior: "emote",
            animation: "dramatic_pose",
            expression: "surprised"
          },
          {
            id: "jump",
            name: "Salto Alegre",
            behavior: "emote",
            animation: "happy_jump",
            expression: "happy"
          },
          { id: "rest", name: "Pausa", behavior: "idle", animation: "idle", expression: "relaxed" }
        ],
        transitions: [
          { id: "t1", fromStateId: "wave", toStateId: "pose", trigger: { type: "timer", seconds: 2.6 } },
          { id: "t2", fromStateId: "pose", toStateId: "jump", trigger: { type: "timer", seconds: 2.4 } },
          { id: "t3", fromStateId: "jump", toStateId: "rest", trigger: { type: "timer", seconds: 2.0 } },
          { id: "t4", fromStateId: "rest", toStateId: "wave", trigger: { type: "timer", seconds: 2.2 } }
        ]
      };

    case "neural_hybrid":
      return {
        id,
        name: "Híbrido Neuronal",
        characterId,
        enabled: true,
        preset,
        initialStateId: "neural",
        states: [
          {
            id: "neural",
            name: "Decisión Neuronal",
            behavior: "neural_decide",
            animation: "idle",
            expression: "happy",
            speed: 1.8,
            neuralBehaviorId: neuralBehaviorId ?? `nn_${characterId}`
          }
        ],
        transitions: []
      };
  }
}

export interface GameUiThemeStyle {
  label: string;
  description: string;
  defaultAccent: string;
  panelBgRgb: string;
  borderColor: string;
  textColor: string;
  mutedTextColor: string;
  titleBackdrop: string;
}

export const GAME_UI_THEME_STYLES: Record<GameUiThemePreset, GameUiThemeStyle> = {
  midnight_glass: {
    label: "Cristal Nocturno",
    description: "Vidrio oscuro cinematográfico",
    defaultAccent: "#38bdf8",
    panelBgRgb: "9, 14, 26",
    borderColor: "rgba(148, 163, 184, 0.32)",
    textColor: "#f1f5f9",
    mutedTextColor: "#94a3b8",
    titleBackdrop:
      "radial-gradient(circle at 50% 35%, rgba(56,189,248,0.22), rgba(7,10,18,0.92) 72%)"
  },
  sakura_vn: {
    label: "Novela Sakura",
    description: "Estética cálida para Novela Visual 3D",
    defaultAccent: "#f472b6",
    panelBgRgb: "28, 16, 30",
    borderColor: "rgba(244, 114, 182, 0.38)",
    textColor: "#fdf2f8",
    mutedTextColor: "#f9a8d4",
    titleBackdrop:
      "radial-gradient(circle at 50% 35%, rgba(244,114,182,0.24), rgba(18,10,20,0.92) 72%)"
  },
  rpg_gold: {
    label: "Crónica RPG",
    description: "Marco dorado cálido para RPG 3D",
    defaultAccent: "#f59e0b",
    panelBgRgb: "23, 18, 13",
    borderColor: "rgba(245, 158, 11, 0.42)",
    textColor: "#fef3c7",
    mutedTextColor: "#fcd34d",
    titleBackdrop:
      "radial-gradient(circle at 50% 35%, rgba(245,158,11,0.24), rgba(15,12,8,0.93) 72%)"
  },
  cyber_neon: {
    label: "Cyber Neón",
    description: "Alto contraste futurista y neón",
    defaultAccent: "#22d3ee",
    panelBgRgb: "6, 12, 22",
    borderColor: "rgba(34, 211, 238, 0.48)",
    textColor: "#ecfeff",
    mutedTextColor: "#67e8f9",
    titleBackdrop:
      "radial-gradient(circle at 50% 35%, rgba(34,211,238,0.24), rgba(4,8,16,0.94) 72%)"
  }
};

export const GAME_UI_THEME_LIST: {
  id: GameUiThemePreset;
  label: string;
  description: string;
  defaultAccent: string;
}[] = (Object.keys(GAME_UI_THEME_STYLES) as GameUiThemePreset[]).map((id) => ({
  id,
  label: GAME_UI_THEME_STYLES[id].label,
  description: GAME_UI_THEME_STYLES[id].description,
  defaultAccent: GAME_UI_THEME_STYLES[id].defaultAccent
}));

export function resolveGameUiConfig(
  gameUi?: Partial<GameUiConfig>,
  genre?: ProjectGenre
): GameUiConfig {
  const defaultPreset: GameUiThemePreset =
    genre === "vn_3d" ? "sakura_vn" : genre === "rpg_3d" ? "rpg_gold" : "midnight_glass";
  const preset =
    gameUi?.themePreset && gameUi.themePreset in GAME_UI_THEME_STYLES
      ? gameUi.themePreset
      : defaultPreset;
  const style = GAME_UI_THEME_STYLES[preset];
  const rawOpacity =
    typeof gameUi?.dialogueOpacity === "number" && Number.isFinite(gameUi.dialogueOpacity)
      ? gameUi.dialogueOpacity
      : DEFAULT_GAME_UI_CONFIG.dialogueOpacity;
  const clampedOpacity = Math.max(0.5, Math.min(1, rawOpacity));
  return {
    ...DEFAULT_GAME_UI_CONFIG,
    themePreset: preset,
    accentColor: gameUi?.accentColor || style.defaultAccent,
    dialogueLayout: gameUi?.dialogueLayout ?? (genre === "rpg_3d" ? "floating" : "bottom"),
    dialogueOpacity: clampedOpacity,
    textSpeed: gameUi?.textSpeed ?? DEFAULT_GAME_UI_CONFIG.textSpeed,
    titleSubtitle: gameUi?.titleSubtitle ?? "",
    startButtonLabel:
      gameUi?.startButtonLabel ??
      (genre === "rpg_3d" ? "Iniciar Aventura" : "Iniciar Historia"),
    titleCoverAssetId: gameUi?.titleCoverAssetId,
    showTitleAuthor: gameUi?.showTitleAuthor ?? true
  };
}

export function getTextSpeedTiming(speed: GameTextSpeed): {
  intervalMs: number;
  charsPerTick: number;
  autoDelayMs: number;
} {
  switch (speed) {
    case "slow":
      return { intervalMs: 36, charsPerTick: 1, autoDelayMs: 2200 };
    case "fast":
      return { intervalMs: 14, charsPerTick: 3, autoDelayMs: 1200 };
    case "instant":
      return { intervalMs: 0, charsPerTick: 9999, autoDelayMs: 1500 };
    case "normal":
    default:
      return { intervalMs: 24, charsPerTick: 2, autoDelayMs: 1700 };
  }
}

export interface BuiltinScenePropMeta {
  id: BuiltinScenePropId;
  label: string;
  category: "rpg" | "vn" | "general";
  defaultColor: string;
  defaultColliderSize: Vec3;
}

export const BUILTIN_SCENE_PROP_LIST: BuiltinScenePropMeta[] = [
  {
    id: "chest",
    label: "Cofre del Tesoro",
    category: "rpg",
    defaultColor: "#b45309",
    defaultColliderSize: [0.95, 0.72, 0.65]
  },
  {
    id: "crystal",
    label: "Cristal Mágico",
    category: "rpg",
    defaultColor: "#38bdf8",
    defaultColliderSize: [0.7, 1.6, 0.7]
  },
  {
    id: "portal",
    label: "Portal Rúnico",
    category: "rpg",
    defaultColor: "#a855f7",
    defaultColliderSize: [1.6, 2.2, 0.45]
  },
  {
    id: "lantern",
    label: "Farol Japonés",
    category: "vn",
    defaultColor: "#fbbf24",
    defaultColliderSize: [0.55, 1.6, 0.55]
  },
  {
    id: "tree_sakura",
    label: "Árbol Sakura",
    category: "vn",
    defaultColor: "#f472b6",
    defaultColliderSize: [1.1, 2.8, 1.1]
  },
  {
    id: "table",
    label: "Mesa / Pupitre",
    category: "vn",
    defaultColor: "#92400e",
    defaultColliderSize: [1.3, 0.82, 0.8]
  },
  {
    id: "pillar",
    label: "Pilar / Columna",
    category: "general",
    defaultColor: "#94a3b8",
    defaultColliderSize: [0.85, 2.6, 0.85]
  },
  {
    id: "crate",
    label: "Caja de Madera",
    category: "general",
    defaultColor: "#a16207",
    defaultColliderSize: [0.9, 0.9, 0.9]
  }
];

export function getBuiltinScenePropMeta(id: BuiltinScenePropId | undefined): BuiltinScenePropMeta {
  return BUILTIN_SCENE_PROP_LIST.find((item) => item.id === id) ?? BUILTIN_SCENE_PROP_LIST[0];
}

export type PropInteractionPresetId =
  | "open_chest"
  | "heal_save_crystal"
  | "pickup_item"
  | "portal_scene"
  | "talk_inspect";

export const PROP_INTERACTION_PRESET_LIST: {
  id: PropInteractionPresetId;
  label: string;
  description: string;
}[] = [
  {
    id: "open_chest",
    label: "Cofre con Tesoro",
    description: "Abre el cofre, otorga ítem + oro y suena fanfarria"
  },
  {
    id: "heal_save_crystal",
    label: "Cristal Curar y Guardar",
    description: "Activa el cristal, restaura HP/MP y guarda en Ranura 1"
  },
  {
    id: "pickup_item",
    label: "Recoger Objeto",
    description: "Oculta el objeto al recogerlo y lo añade a la mochila"
  },
  {
    id: "portal_scene",
    label: "Portal entre Escenas",
    description: "Cambia de escena con fundido al acercarte"
  },
  {
    id: "talk_inspect",
    label: "Examinar / Diálogo",
    description: "Inicia un diálogo al interactuar con [E]"
  }
];

export function getDefaultInteractionPresetForProp(prop: SceneProp): PropInteractionPresetId {
  switch (prop.builtinProp) {
    case "chest":
      return "open_chest";
    case "crystal":
      return "heal_save_crystal";
    case "portal":
      return "portal_scene";
    case "crate":
      return "pickup_item";
    default:
      return "talk_inspect";
  }
}

export function createTriggerForProp(
  prop: SceneProp,
  preset: PropInteractionPresetId,
  ctx?: {
    triggerId?: string;
    firstItemId?: string;
    targetSceneId?: string;
    firstDialogueId?: string;
  }
): SceneTrigger {
  const id = ctx?.triggerId ?? `trig_${prop.id}_${Date.now().toString(36).slice(-4)}`;
  const position: Vec3 = [prop.position[0], prop.position[1], prop.position[2]];

  switch (preset) {
    case "open_chest":
      return {
        id,
        name: `Abrir ${prop.name}`,
        enabled: true,
        once: true,
        kind: "interact",
        position,
        radius: 1.85,
        promptLabel: `Abrir ${prop.name}`,
        color: "#f59e0b",
        linkedPropId: prop.id,
        actions: [
          { type: "set_prop_state", propId: prop.id, state: "open" },
          { type: "play_sfx", sfx: "quest_complete" },
          { type: "give_item", itemId: ctx?.firstItemId ?? "pocion_vida", quantity: 1 },
          { type: "set_var", variable: "oro", op: "add", value: 25 },
          { type: "notify", message: `¡Abriste ${prop.name}! +25 Oro` }
        ]
      };
    case "heal_save_crystal":
      return {
        id,
        name: `Activar ${prop.name}`,
        enabled: true,
        once: false,
        kind: "interact",
        position,
        radius: 2.0,
        promptLabel: `Curar y Guardar (${prop.name})`,
        color: "#38bdf8",
        linkedPropId: prop.id,
        actions: [
          { type: "set_prop_state", propId: prop.id, state: "activated" },
          { type: "set_var", variable: "hp", op: "set", value: 100 },
          { type: "set_var", variable: "mp", op: "set", value: 40 },
          { type: "play_sfx", sfx: "magic_sparkle" },
          { type: "quick_save", slotId: "slot_1" },
          { type: "notify", message: "HP/MP restaurados y partida guardada (Ranura 1)." }
        ]
      };
    case "pickup_item":
      return {
        id,
        name: `Recoger ${prop.name}`,
        enabled: true,
        once: true,
        kind: "interact",
        position,
        radius: 1.7,
        promptLabel: `Recoger ${prop.name}`,
        color: "#10b981",
        linkedPropId: prop.id,
        actions: [
          { type: "set_prop_state", propId: prop.id, state: "hidden" },
          { type: "play_sfx", sfx: "chime" },
          { type: "give_item", itemId: ctx?.firstItemId ?? "llave_antigua", quantity: 1 }
        ]
      };
    case "portal_scene":
      return {
        id,
        name: `Portal ${prop.name}`,
        enabled: true,
        once: false,
        kind: "enter",
        position,
        radius: 1.6,
        promptLabel: `Cruzar ${prop.name}`,
        color: "#a855f7",
        linkedPropId: prop.id,
        actions: [
          { type: "set_prop_state", propId: prop.id, state: "activated" },
          { type: "play_sfx", sfx: "whoosh" },
          { type: "change_scene", sceneId: ctx?.targetSceneId ?? "scene_main", fade: "fade_black" }
        ]
      };
    case "talk_inspect":
    default:
      return {
        id,
        name: `Examinar ${prop.name}`,
        enabled: true,
        once: false,
        kind: "interact",
        position,
        radius: 1.85,
        promptLabel: `Examinar ${prop.name}`,
        color: "#f472b6",
        linkedPropId: prop.id,
        actions: [{ type: "start_dialogue", dialogueId: ctx?.firstDialogueId ?? "main_story" }]
      };
  }
}

export const DEFAULT_PLAYER_SKILLS: BattleSkillDefinition[] = [
  {
    id: "skill_golpe_estelar",
    name: "Golpe Estelar",
    mpCost: 10,
    power: 24,
    kind: "damage",
    description: "Ataque potente imbuido de energía."
  },
  {
    id: "skill_luz_sanadora",
    name: "Luz Sanadora",
    mpCost: 8,
    power: 35,
    kind: "heal",
    description: "Restaura HP usando energía mágica."
  }
];

export function createDefaultBattleEncounter(
  partial?: Partial<BattleEncounterDefinition>
): BattleEncounterDefinition {
  const id = `battle_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  return {
    id,
    name: "Nuevo Encuentro",
    enemyName: "Guardián",
    enemyMaxHp: 75,
    enemyAtk: 12,
    enemyDef: 3,
    canFlee: true,
    rewardExp: 60,
    rewardGold: 35,
    skills: DEFAULT_PLAYER_SKILLS.map((s) => ({ ...s })),
    ...partial
  };
}

