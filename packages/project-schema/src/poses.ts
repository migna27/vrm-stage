import type { Vec3, VrmBoneName } from "./types.js";

export type PosePresetId =
  | "neutral"
  | "heroic_stance"
  | "peace_wave"
  | "thinking_pose"
  | "seated_chill"
  | "action_slash";

export interface PosePresetDefinition {
  id: PosePresetId;
  label: string;
  description: string;
  bones: Partial<Record<VrmBoneName, Vec3>>;
}

export const POSE_EDITABLE_BONES: { id: VrmBoneName; label: string }[] = [
  { id: "hips", label: "Cadera (hips)" },
  { id: "spine", label: "Columna (spine)" },
  { id: "chest", label: "Pecho (chest)" },
  { id: "neck", label: "Cuello (neck)" },
  { id: "head", label: "Cabeza (head)" },
  { id: "leftUpperArm", label: "Brazo Sup. Izq." },
  { id: "rightUpperArm", label: "Brazo Sup. Der." },
  { id: "leftLowerArm", label: "Antebrazo Izq." },
  { id: "rightLowerArm", label: "Antebrazo Der." },
  { id: "leftUpperLeg", label: "Muslo Izq." },
  { id: "rightUpperLeg", label: "Muslo Der." }
];

export const POSE_PRESET_LIST: PosePresetDefinition[] = [
  {
    id: "neutral",
    label: "Neutral",
    description: "Sin modificaciones sobre la animación base",
    bones: {}
  },
  {
    id: "heroic_stance",
    label: "Postura Heroica",
    description: "Pecho erguido y mirada decidida",
    bones: {
      spine: [-6, -8, 0],
      chest: [-8, -6, 0],
      head: [-6, 12, -3],
      leftUpperArm: [12, 0, -18],
      rightUpperArm: [-18, 0, 22],
      leftLowerArm: [-32, 0, 0],
      rightLowerArm: [-28, 0, 0],
      leftUpperLeg: [-8, 0, 8],
      rightUpperLeg: [6, 0, -8]
    }
  },
  {
    id: "peace_wave",
    label: "Saludo Alegre",
    description: "Brazo derecho elevado e inclinación simpática",
    bones: {
      spine: [0, 6, -5],
      head: [-4, 10, 8],
      rightUpperArm: [-42, -18, 52],
      rightLowerArm: [-48, 0, 14],
      leftUpperArm: [10, 0, -10],
      leftLowerArm: [-18, 0, 0]
    }
  },
  {
    id: "thinking_pose",
    label: "Pensativo",
    description: "Cabeza inclinada y mano hacia el mentón",
    bones: {
      spine: [6, -6, 0],
      neck: [8, 0, 4],
      head: [12, -10, 6],
      rightUpperArm: [-52, 18, 12],
      rightLowerArm: [-78, 12, -10],
      leftUpperArm: [14, 12, -16],
      leftLowerArm: [-52, 0, 0]
    }
  },
  {
    id: "seated_chill",
    label: "Sentado Relax",
    description: "Piernas flexionadas al frente y postura relajada",
    bones: {
      hips: [0, 0, 0],
      spine: [-8, 0, 0],
      head: [6, 6, -4],
      leftUpperArm: [10, 0, -10],
      rightUpperArm: [10, 0, 10],
      leftLowerArm: [-28, 0, 0],
      rightLowerArm: [-28, 0, 0],
      leftUpperLeg: [-78, 6, 8],
      rightUpperLeg: [-78, -6, -8]
    }
  },
  {
    id: "action_slash",
    label: "Corte Acción",
    description: "Torso girado en pose dinámica de combate",
    bones: {
      hips: [8, -22, 0],
      spine: [14, 20, -6],
      chest: [8, 18, 0],
      head: [-10, -28, 4],
      rightUpperArm: [-68, -22, 28],
      rightLowerArm: [-24, 0, 0],
      leftUpperArm: [28, 18, -32],
      leftLowerArm: [-36, 0, 0],
      leftUpperLeg: [-24, 0, 10],
      rightUpperLeg: [22, 0, -12]
    }
  }
];
