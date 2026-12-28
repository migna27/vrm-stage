import {
  DEFAULT_SHADER_OVERRIDE,
  DEFAULT_SPRING_PHYSICS,
  type LightingConfig,
  type LightingPresetId,
  type VRMStageProject
} from "./types.js";
import { createDefaultNeuralBehavior, createFsmFromPreset } from "./presets.js";

export const LIGHTING_PRESETS: Record<LightingPresetId, Omit<LightingConfig, "dynamicLights">> = {
  sunny_day: {
    preset: "sunny_day",
    keyColor: "#fff4e0",
    keyIntensity: 2.3,
    keyAzimuthDeg: 38,
    keyElevationDeg: 52,
    fillColor: "#b9d9ff",
    fillIntensity: 0.95,
    rimColor: "#8ec5ff",
    rimIntensity: 1.25,
    skyTopColor: "#3b82f6",
    skyBottomColor: "#dbeafe",
    groundColor: "#475569",
    fogEnabled: true,
    fogColor: "#cbd5e1",
    fogNear: 12,
    fogFar: 42,
    shadowsEnabled: true
  },
  anime_sunset: {
    preset: "anime_sunset",
    keyColor: "#ff9966",
    keyIntensity: 2.6,
    keyAzimuthDeg: 58,
    keyElevationDeg: 22,
    fillColor: "#6366f1",
    fillIntensity: 0.75,
    rimColor: "#fb7185",
    rimIntensity: 1.9,
    skyTopColor: "#312e81",
    skyBottomColor: "#fb923c",
    groundColor: "#2e1f3a",
    fogEnabled: true,
    fogColor: "#7c3f58",
    fogNear: 10,
    fogFar: 38,
    shadowsEnabled: true
  },
  neon_night: {
    preset: "neon_night",
    keyColor: "#38bdf8",
    keyIntensity: 1.5,
    keyAzimuthDeg: -42,
    keyElevationDeg: 38,
    fillColor: "#1e1b4b",
    fillIntensity: 0.6,
    rimColor: "#e879f9",
    rimIntensity: 2.4,
    skyTopColor: "#090d1f",
    skyBottomColor: "#1e1b4b",
    groundColor: "#0f172a",
    fogEnabled: true,
    fogColor: "#0f172a",
    fogNear: 8,
    fogFar: 32,
    shadowsEnabled: true
  },
  studio: {
    preset: "studio",
    keyColor: "#ffffff",
    keyIntensity: 2.1,
    keyAzimuthDeg: 30,
    keyElevationDeg: 45,
    fillColor: "#e2e8f0",
    fillIntensity: 1.0,
    rimColor: "#93c5fd",
    rimIntensity: 1.5,
    skyTopColor: "#1e293b",
    skyBottomColor: "#334155",
    groundColor: "#1f2937",
    fogEnabled: false,
    fogColor: "#1e293b",
    fogNear: 15,
    fogFar: 50,
    shadowsEnabled: true
  },
  dramatic: {
    preset: "dramatic",
    keyColor: "#fde68a",
    keyIntensity: 2.8,
    keyAzimuthDeg: -65,
    keyElevationDeg: 28,
    fillColor: "#1e293b",
    fillIntensity: 0.35,
    rimColor: "#38bdf8",
    rimIntensity: 2.2,
    skyTopColor: "#020617",
    skyBottomColor: "#1e293b",
    groundColor: "#090d16",
    fogEnabled: true,
    fogColor: "#090d16",
    fogNear: 7,
    fogFar: 28,
    shadowsEnabled: true
  }
};

export function createSampleProject(): VRMStageProject {
  return {
    schemaVersion: "1.0.0",
    meta: {
      title: "Mi Primera Historia VRM",
      author: "VRMStage Creator",
      version: "0.1.0",
      description: "Escena interactiva de ejemplo con personaje customizable, accesorios con física y cinemática encadenada."
    },
    renderSettings: {
      aspectRatio: "free",
      resolution: "1080p",
      quality: "high",
      antialias: true,
      maxPixelRatio: 2
    },
    assets: [],
    activeSceneId: "scene_plaza",
    scenes: [
      {
        id: "scene_plaza",
        name: "Escenario Principal",
        stagePreset: "cyber_plaza",
        autoOptimizeEnvironment: true,
        characters: [
          {
            id: "hana",
            name: "Hana",
            assetId: "builtin:demo-humanoid",
            position: [0.35, 0, 0],
            rotationYDeg: 0,
            scale: 1,
            expression: "happy",
            expressionWeights: { happy: 0.45 },
            customExpressions: [
              { id: "expr_star", name: "Brillo Estelar", weights: { happy: 0.85, surprised: 0.25 } }
            ],
            animation: "idle",
            controllerMode: "vn_stage",
            shaderOverride: { ...DEFAULT_SHADER_OVERRIDE },
            springBoneWindScale: 1.0,
            lookAtCamera: true,
            attachments: [
              {
                id: "att_halo",
                name: "Halo Energético",
                bone: "head",
                kind: "builtin_prop",
                visible: true,
                position: [0, 0.34, -0.02],
                rotationDeg: [8, 0, 0],
                scale: [1, 1, 1],
                builtinProp: "halo",
                shaderOverride: {
                  ...DEFAULT_SHADER_OVERRIDE,
                  preset: "neon_emissive",
                  color: "#38bdf8",
                  secondaryColor: "#a855f7",
                  intensity: 1.35
                },
                physics: {
                  ...DEFAULT_SPRING_PHYSICS,
                  enabled: true,
                  stiffness: 12,
                  damping: 3.5,
                  windScale: 0.7
                }
              },
              {
                id: "att_hand_aura",
                name: "Chispas en Mano",
                bone: "rightHand",
                kind: "particles",
                visible: true,
                position: [0, 0.05, 0],
                rotationDeg: [0, 0, 0],
                scale: [1, 1, 1],
                particles: {
                  preset: "sparkles",
                  color: "#38bdf8",
                  secondaryColor: "#f472b6",
                  count: 42,
                  size: 0.055,
                  speed: 0.75,
                  spread: 0.24,
                  gravity: -0.25,
                  opacity: 0.9
                }
              }
            ]
          },
          {
            id: "sora",
            name: "Sora",
            assetId: "builtin:demo-humanoid",
            position: [-1.55, 0, -0.85],
            rotationYDeg: 28,
            scale: 0.96,
            expression: "relaxed",
            expressionWeights: { relaxed: 0.5 },
            customExpressions: [],
            animation: "idle",
            controllerMode: "vn_stage",
            shaderOverride: {
              ...DEFAULT_SHADER_OVERRIDE,
              preset: "rim_glow",
              color: "#a78bfa",
              secondaryColor: "#38bdf8",
              intensity: 1.05
            },
            springBoneWindScale: 1.0,
            lookAtCamera: true,
            attachments: [
              {
                id: "att_sora_visor",
                name: "Visor Cyber",
                bone: "head",
                kind: "builtin_prop",
                visible: true,
                position: [0, 0.14, 0.14],
                rotationDeg: [0, 0, 0],
                scale: [1, 1, 1],
                builtinProp: "visor",
                shaderOverride: {
                  ...DEFAULT_SHADER_OVERRIDE,
                  preset: "neon_emissive",
                  color: "#c084fc",
                  secondaryColor: "#38bdf8",
                  intensity: 1.3
                }
              }
            ]
          }
        ],
        lighting: {
          ...LIGHTING_PRESETS.anime_sunset,
          dynamicLights: [
            {
              id: "dlight_1",
              name: "Luz Mágica Cálida",
              enabled: true,
              kind: "point",
              position: [-1.8, 1.9, 1.6],
              color: "#fb923c",
              intensity: 2.2,
              distance: 8
            }
          ]
        },
        postFx: {
          bloomEnabled: true,
          bloomStrength: 0.24,
          bloomRadius: 0.45,
          bloomThreshold: 0.92,
          vignetteEnabled: true,
          vignetteIntensity: 0.28,
          exposure: 1.02
        },
        sceneParticles: "sakura",
        physics: {
          gravity: -9.81,
          wind: [0.35, 0, 0.12],
          windTurbulence: 0.45,
          groundY: 0,
          stageRadius: 12,
          colliders: []
        },
        initialCamera: {
          preset: "medium",
          targetCharacterId: "hana",
          fov: 38
        },
        activeDialogueId: "main_story"
      }
    ],
    dialogues: [
      {
        id: "main_story",
        name: "Historia Principal",
        nodes: [
          {
            id: "intro",
            type: "camera",
            shot: { preset: "medium", targetCharacterId: "hana" },
            durationSec: 1.0,
            easing: "easeInOut"
          },
          {
            id: "say_1",
            type: "say",
            speakerId: "hana",
            speakerName: "Hana",
            expression: "happy",
            animation: "wave",
            text: "¡Hola! Bienvenido a VRMStage. Ahora incluye misiones, eventos, máquinas de estado (FSM) e IA neuronal ligera."
          },
          {
            id: "quest_talk",
            type: "quest",
            action: "complete_objective",
            questId: "quest_explore",
            objectiveId: "obj_talk"
          },
          {
            id: "say_2",
            type: "say",
            speakerId: "hana",
            speakerName: "Hana",
            expression: "surprised",
            animation: "talk",
            text: "¿Qué quieres probar ahora mismo en esta escena?"
          },
          {
            id: "branch_1",
            type: "choice",
            choices: [
              {
                id: "opt_cine",
                label: "Ver cinemática encadenada (cámara + pose + luces)",
                targetCinematicId: "cine_showcase"
              },
              {
                id: "opt_explore",
                label: "Caminar en 3ª persona (WASD + Shift + Espacio)",
                switchMode: "third_person"
              },
              {
                id: "opt_closeup",
                label: "Acercar cámara y cambiar ambiente a Noche Neón",
                targetNodeId: "neon_path"
              }
            ]
          },
          {
            id: "neon_path",
            type: "effect",
            lightPreset: "neon_night",
            sceneParticles: "dust"
          },
          {
            id: "var_neon",
            type: "set_var",
            variable: "visitado_neon",
            op: "set",
            value: true
          },
          {
            id: "var_aff",
            type: "set_var",
            variable: "afinidad",
            op: "add",
            value: 1
          },
          {
            id: "cam_neon",
            type: "camera",
            shot: { preset: "closeup", targetCharacterId: "hana" },
            durationSec: 1.1,
            easing: "easeInOut"
          },
          {
            id: "say_neon",
            type: "say",
            speakerId: "hana",
            speakerName: "Hana",
            expression: "relaxed",
            animation: "dramatic_pose",
            text: "¡Mira cómo resaltan la luz de contorno (Rim Light) y el brillo del halo en modo Noche Neón!"
          },
          {
            id: "jump_back",
            type: "jump",
            targetNodeId: "say_2"
          }
        ]
      }
    ],
    cinematics: [
      {
        id: "cine_showcase",
        name: "Demostración Cinemática",
        steps: [
          {
            id: "step_1",
            label: "Plano General + Atardecer",
            type: "camera",
            durationSec: 1.2,
            camera: { preset: "wide", targetCharacterId: "hana" },
            easing: "easeInOut"
          },
          {
            id: "step_2",
            label: "Saludo Alegre",
            type: "animation",
            durationSec: 1.6,
            characterId: "hana",
            animation: "wave",
            expression: "happy"
          },
          {
            id: "step_3",
            label: "Cambio a Noche Neón + Sacudida",
            type: "effect",
            durationSec: 0.7,
            lightPreset: "neon_night",
            sceneParticles: "sakura",
            bloomStrength: 0.26,
            cameraShake: 0.2
          },
          {
            id: "step_4",
            label: "Acercamiento Dramático",
            type: "camera",
            durationSec: 1.3,
            camera: { preset: "closeup", targetCharacterId: "hana" },
            easing: "easeInOut",
            parallel: true
          },
          {
            id: "step_5",
            label: "Pose Épica",
            type: "animation",
            durationSec: 1.8,
            characterId: "hana",
            animation: "dramatic_pose",
            expression: "surprised"
          },
          {
            id: "step_6",
            label: "Línea Final",
            type: "dialogue",
            durationSec: 2.2,
            speaker: "Hana",
            text: "¡Cinemática encadenada completada! También puedes grabarla en video .webm."
          }
        ]
      }
    ],
    variables: {
      afinidad: 1,
      visitado_neon: false
    },
    quests: [
      {
        id: "quest_explore",
        title: "Explora VRMStage",
        description: "Prueba el diálogo interactivo y el cambio dinámico de ambiente.",
        status: "active",
        autoStart: true,
        objectives: [
          {
            id: "obj_talk",
            label: "Hablar con Hana",
            completed: false
          },
          {
            id: "obj_neon",
            label: "Activar el ambiente Noche Neón",
            completed: false,
            bindVariable: "visitado_neon",
            bindOp: "==",
            bindValue: true
          }
        ],
        rewardVars: [
          { variable: "afinidad", op: "add", value: 2 }
        ]
      }
    ],
    events: [
      {
        id: "ev_neon_quest",
        name: "Desbloquear Noche Neón",
        enabled: true,
        once: true,
        trigger: { type: "on_variable_change", variable: "visitado_neon" },
        conditions: [{ variable: "visitado_neon", op: "==", value: true }],
        actions: [{ type: "notify", message: "¡Ambiente Noche Neón desbloqueado!" }]
      }
    ],
    stateMachines: [
      createFsmFromPreset("friendly_npc", "sora", "nn_sora")
    ],
    neuralBehaviors: [
      createDefaultNeuralBehavior("sora", "curious_companion")
    ]
  };
}
