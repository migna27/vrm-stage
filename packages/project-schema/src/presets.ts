import type {
  FsmPresetId,
  NeuralBehaviorConfig,
  StateMachineDefinition,
  TinyMlpPresetId,
  TinyMlpWeights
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
