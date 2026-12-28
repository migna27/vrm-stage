import * as THREE from "three";
import type { ProceduralAnimName, Vec3, VrmBoneName } from "@vrmstage/project-schema";

export type BoneLookup = (bone: VrmBoneName) => THREE.Object3D | null;

interface BonePose {
  x?: number;
  y?: number;
  z?: number;
}

type PoseMap = Partial<Record<VrmBoneName, BonePose>>;

export const PROCEDURAL_ANIM_LIST: { id: ProceduralAnimName; label: string }[] = [
  { id: "idle", label: "Reposo (Idle)" },
  { id: "walk", label: "Caminar (Walk)" },
  { id: "run", label: "Correr (Run)" },
  { id: "wave", label: "Saludar (Wave)" },
  { id: "talk", label: "Hablar (Talk)" },
  { id: "nod", label: "Asentir (Nod)" },
  { id: "happy_jump", label: "Salto Alegre (Jump)" },
  { id: "dramatic_pose", label: "Pose Épica (Dramatic)" }
];

function computePose(anim: string, t: number, isVrm: boolean): { bones: PoseMap; hipsOffsetY: number } {
  // VRM T-pose arms point outward along +/-X, while DemoHumanoid arms hang along -Y.
  // We normalize arm down offset automatically based on rig type.
  const armRestZ = isVrm ? 1.18 : 0.14;
  let hipsOffsetY = 0;
  const bones: PoseMap = {
    spine: { x: Math.sin(t * 1.8) * 0.025 },
    chest: { x: Math.sin(t * 1.8) * 0.02 },
    head: { y: Math.sin(t * 0.7) * 0.04, x: Math.sin(t * 1.4) * 0.02 },
    leftUpperArm: { z: armRestZ, x: 0.04 },
    rightUpperArm: { z: -armRestZ, x: 0.04 },
    leftLowerArm: { x: -0.12 },
    rightLowerArm: { x: -0.12 },
    leftUpperLeg: { x: 0 },
    rightUpperLeg: { x: 0 },
    leftLowerLeg: { x: 0 },
    rightLowerLeg: { x: 0 }
  };

  switch (anim) {
    case "walk": {
      const s = Math.sin(t * 6.5);
      const c = Math.cos(t * 6.5);
      hipsOffsetY = Math.abs(c) * 0.035;
      bones.spine = { y: s * 0.08, x: 0.06 };
      bones.leftUpperLeg = { x: s * 0.45 };
      bones.rightUpperLeg = { x: -s * 0.45 };
      bones.leftLowerLeg = { x: Math.max(0, -s) * 0.55 };
      bones.rightLowerLeg = { x: Math.max(0, s) * 0.55 };
      bones.leftUpperArm = { z: armRestZ, x: -s * 0.35 };
      bones.rightUpperArm = { z: -armRestZ, x: s * 0.35 };
      bones.leftLowerArm = { x: -0.25 };
      bones.rightLowerArm = { x: -0.25 };
      break;
    }
    case "run": {
      const s = Math.sin(t * 11.0);
      const c = Math.cos(t * 11.0);
      hipsOffsetY = Math.abs(c) * 0.065;
      bones.spine = { y: s * 0.14, x: 0.18 };
      bones.leftUpperLeg = { x: s * 0.8 };
      bones.rightUpperLeg = { x: -s * 0.8 };
      bones.leftLowerLeg = { x: Math.max(0, -s) * 1.1 };
      bones.rightLowerLeg = { x: Math.max(0, s) * 1.1 };
      bones.leftUpperArm = { z: armRestZ * 0.9, x: -s * 0.75 };
      bones.rightUpperArm = { z: -armRestZ * 0.9, x: s * 0.75 };
      bones.leftLowerArm = { x: -0.95 };
      bones.rightLowerArm = { x: -0.95 };
      break;
    }
    case "wave": {
      const w = Math.sin(t * 7.5);
      bones.head = { z: 0.08, y: Math.sin(t * 2) * 0.06 };
      bones.spine = { z: -0.05 };
      bones.rightUpperArm = {
        z: isVrm ? 1.05 : -2.45,
        x: isVrm ? -0.35 : -0.35
      };
      bones.rightLowerArm = {
        z: w * 0.38,
        x: -0.45
      };
      bones.leftUpperArm = { z: armRestZ, x: 0.06 };
      break;
    }
    case "talk": {
      const g1 = Math.sin(t * 4.2);
      const g2 = Math.cos(t * 3.1);
      bones.head = { x: g1 * 0.06, y: g2 * 0.09 };
      bones.chest = { y: g2 * 0.06 };
      bones.rightUpperArm = { z: -armRestZ * 0.78, x: -0.38 + g1 * 0.14 };
      bones.rightLowerArm = { x: -0.75 + g2 * 0.16 };
      bones.leftUpperArm = { z: armRestZ * 0.82, x: -0.26 - g2 * 0.1 };
      bones.leftLowerArm = { x: -0.55 + g1 * 0.12 };
      break;
    }
    case "nod": {
      const n = Math.sin(t * 5.2);
      bones.head = { x: 0.12 + n * 0.2 };
      bones.neck = { x: n * 0.08 };
      break;
    }
    case "happy_jump": {
      const cycle = Math.abs(Math.sin(t * 4.5));
      hipsOffsetY = cycle * 0.24;
      bones.rightUpperArm = { z: isVrm ? 0.9 : -2.55, x: -0.2 };
      bones.leftUpperArm = { z: isVrm ? -0.9 : 2.55, x: -0.2 };
      bones.leftLowerLeg = { x: cycle * 0.45 };
      bones.rightLowerLeg = { x: cycle * 0.45 };
      bones.head = { x: -0.08 * cycle };
      break;
    }
    case "dramatic_pose": {
      const breath = Math.sin(t * 2.2) * 0.04;
      bones.spine = { y: -0.24, x: -0.06 };
      bones.chest = { y: -0.14 };
      bones.head = { y: 0.28, z: -0.06 };
      bones.rightUpperArm = { z: isVrm ? 0.35 : -1.85, x: -0.65 + breath };
      bones.rightLowerArm = { x: -0.35 };
      bones.leftUpperArm = { z: armRestZ * 0.65, x: 0.35 };
      bones.leftLowerArm = { x: -0.85 };
      bones.leftUpperLeg = { x: -0.14, z: 0.12 };
      bones.rightUpperLeg = { x: 0.12, z: -0.12 };
      break;
    }
    case "idle":
    default:
      hipsOffsetY = Math.sin(t * 1.8) * 0.012;
      break;
  }

  return { bones, hipsOffsetY };
}

/**
 * Applies smooth cross-faded procedural animations to any VRM or DemoHumanoid rig.
 */
export class ProceduralAnimator {
  private time = 0;
  private baseHipsY: number | null = null;

  reset(): void {
    this.time = 0;
    this.baseHipsY = null;
  }

  update(
    animName: string,
    dt: number,
    getBone: BoneLookup,
    isVrm: boolean,
    poseOverrides?: Partial<Record<VrmBoneName, Vec3>>
  ): void {
    this.time += dt;
    const { bones, hipsOffsetY } = computePose(animName, this.time, isVrm);
    const blend = 1 - Math.exp(-dt * 10);

    const hips = getBone("hips");
    if (hips) {
      if (this.baseHipsY === null) {
        this.baseHipsY = hips.position.y;
      }
      hips.position.y = THREE.MathUtils.lerp(hips.position.y, this.baseHipsY + hipsOffsetY, blend);
    }

    const boneKeys = new Set<VrmBoneName>([
      "hips",
      "spine",
      "chest",
      "neck",
      "head",
      "leftUpperArm",
      "rightUpperArm",
      "leftLowerArm",
      "rightLowerArm",
      "leftUpperLeg",
      "rightUpperLeg",
      "leftLowerLeg",
      "rightLowerLeg"
    ]);
    if (poseOverrides) {
      for (const k of Object.keys(poseOverrides) as VrmBoneName[]) {
        boneKeys.add(k);
      }
    }

    for (const key of boneKeys) {
      const node = getBone(key);
      if (!node) continue;
      const target = bones[key] ?? {};
      const ov = poseOverrides?.[key];
      const ox = ov ? THREE.MathUtils.degToRad(ov[0]) : 0;
      const oy = ov ? THREE.MathUtils.degToRad(ov[1]) : 0;
      const oz = ov ? THREE.MathUtils.degToRad(ov[2]) : 0;
      node.rotation.x = THREE.MathUtils.lerp(node.rotation.x, (target.x ?? 0) + ox, blend);
      node.rotation.y = THREE.MathUtils.lerp(node.rotation.y, (target.y ?? 0) + oy, blend);
      node.rotation.z = THREE.MathUtils.lerp(node.rotation.z, (target.z ?? 0) + oz, blend);
    }
  }
}
