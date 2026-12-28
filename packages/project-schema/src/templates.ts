import {
  DEFAULT_SHADER_OVERRIDE,
  DEFAULT_SPRING_PHYSICS,
  type VRMStageProject
} from "./types.js";
import { createDefaultNeuralBehavior, createFsmFromPreset } from "./presets.js";
import { createSampleProject, LIGHTING_PRESETS } from "./sampleProject.js";

export type ProjectTemplateId =
  | "vn_anime"
  | "third_person_explore"
  | "vrm_showcase"
  | "neural_ai_lab";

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
