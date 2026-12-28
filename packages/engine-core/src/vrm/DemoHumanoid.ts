import * as THREE from "three";
import type { ExpressionPresetName, VrmBoneName } from "@vrmstage/project-schema";

export interface HumanoidRigHandle {
  root: THREE.Group;
  getBone: (name: VrmBoneName) => THREE.Object3D | null;
  getExpression: () => ExpressionPresetName;
  setExpression: (preset: ExpressionPresetName, weights?: Record<string, number>) => void;
  setBlink: (amount: number) => void;
  setMouthOpen: (amount: number) => void;
  dispose: () => void;
}

/**
 * Stylized anime-inspired built-in demo humanoid with full VRM-compatible bone hierarchy.
 * Allows users to immediately test Character Studio, bone attachments, shaders, physics,
 * animations, and dialogues before dropping in their own .vrm model.
 */
export function createDemoHumanoid(): HumanoidRigHandle {
  const root = new THREE.Group();
  root.name = "DemoHumanoidRoot";

  const bones = new Map<VrmBoneName, THREE.Object3D>();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#fde2d2", roughness: 0.55, metalness: 0.02 })
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#4f46e5", roughness: 0.38, metalness: 0.12 })
  );
  const hairAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#818cf8",
      roughness: 0.3,
      emissive: "#312e81",
      emissiveIntensity: 0.25
    })
  );
  const outfitMainMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.45, metalness: 0.15 })
  );
  const outfitAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#38bdf8",
      roughness: 0.25,
      emissive: "#0284c7",
      emissiveIntensity: 0.35
    })
  );
  const skirtMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#312e81", roughness: 0.5, metalness: 0.08 })
  );
  const eyeWhiteMat = trackMat(
    new THREE.MeshBasicMaterial({ color: "#ffffff" })
  );
  const irisMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#38bdf8",
      emissive: "#0ea5e9",
      emissiveIntensity: 0.5,
      roughness: 0.2
    })
  );
  const pupilMat = trackMat(new THREE.MeshBasicMaterial({ color: "#0f172a" }));
  const mouthMat = trackMat(new THREE.MeshBasicMaterial({ color: "#fb7185" }));
  const browMat = trackMat(new THREE.MeshBasicMaterial({ color: "#312e81" }));

  const addMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number],
    rot?: [number, number, number],
    scale?: [number, number, number]
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    if (scale) m.scale.set(scale[0], scale[1], scale[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Hips
  const hips = new THREE.Group();
  hips.position.set(0, 0.92, 0);
  root.add(hips);
  bones.set("hips", hips);

  // Pelvis / stylized skirt
  addMesh(hips, trackGeo(new THREE.CylinderGeometry(0.14, 0.26, 0.32, 20)), skirtMat, [0, -0.06, 0]);
  addMesh(hips, trackGeo(new THREE.TorusGeometry(0.155, 0.018, 10, 24)), outfitAccentMat, [0, 0.06, 0], [Math.PI / 2, 0, 0]);

  // Spine -> Chest -> UpperChest -> Neck -> Head
  const spine = new THREE.Group();
  spine.position.set(0, 0.1, 0);
  hips.add(spine);
  bones.set("spine", spine);

  const chest = new THREE.Group();
  chest.position.set(0, 0.16, 0);
  spine.add(chest);
  bones.set("chest", chest);

  const upperChest = new THREE.Group();
  upperChest.position.set(0, 0.14, 0);
  chest.add(upperChest);
  bones.set("upperChest", upperChest);

  // Torso jacket
  addMesh(spine, trackGeo(new THREE.CylinderGeometry(0.14, 0.115, 0.24, 18)), outfitMainMat, [0, 0.1, 0]);
  addMesh(chest, trackGeo(new THREE.CylinderGeometry(0.155, 0.135, 0.24, 18)), outfitMainMat, [0, 0.08, 0]);
  // Collar & glowing tie emblem
  addMesh(upperChest, trackGeo(new THREE.CylinderGeometry(0.11, 0.14, 0.07, 16)), outfitAccentMat, [0, 0.04, 0]);
  addMesh(chest, trackGeo(new THREE.BoxGeometry(0.055, 0.16, 0.02)), outfitAccentMat, [0, 0.06, 0.145]);

  const neck = new THREE.Group();
  neck.position.set(0, 0.09, 0);
  upperChest.add(neck);
  bones.set("neck", neck);
  addMesh(neck, trackGeo(new THREE.CylinderGeometry(0.048, 0.055, 0.11, 14)), skinMat, [0, 0.04, 0]);

  const head = new THREE.Group();
  head.position.set(0, 0.09, 0);
  neck.add(head);
  bones.set("head", head);

  // Stylized head sphere
  addMesh(head, trackGeo(new THREE.SphereGeometry(0.165, 28, 24)), skinMat, [0, 0.14, 0], undefined, [0.95, 1.02, 0.94]);

  // Hair cap + bangs (inverted cones falling smoothly over the forehead above the eyes) + side locks + back hair
  addMesh(head, trackGeo(new THREE.SphereGeometry(0.178, 24, 20, 0, Math.PI * 2, 0, Math.PI * 0.56)), hairMat, [0, 0.165, -0.012], [-0.14, 0, 0]);
  addMesh(head, trackGeo(new THREE.ConeGeometry(0.048, 0.12, 12)), hairAccentMat, [-0.072, 0.245, 0.132], [Math.PI - 0.25, 0, -0.18]);
  addMesh(head, trackGeo(new THREE.ConeGeometry(0.044, 0.11, 12)), hairMat, [0.0, 0.252, 0.142], [Math.PI - 0.22, 0, 0.03]);
  addMesh(head, trackGeo(new THREE.ConeGeometry(0.048, 0.12, 12)), hairAccentMat, [0.072, 0.245, 0.132], [Math.PI - 0.25, 0, 0.18]);
  // Side hair strands
  addMesh(head, trackGeo(new THREE.CapsuleGeometry(0.036, 0.22, 6, 12)), hairMat, [-0.155, 0.03, 0.04], [0, 0, 0.12]);
  addMesh(head, trackGeo(new THREE.CapsuleGeometry(0.036, 0.22, 6, 12)), hairMat, [0.155, 0.03, 0.04], [0, 0, -0.12]);
  // Back hair ponytail/flowing silhouette
  addMesh(head, trackGeo(new THREE.CapsuleGeometry(0.12, 0.28, 8, 16)), hairMat, [0, 0.0, -0.11], [0.18, 0, 0]);

  // Expressive Eyes
  const leftEyeGroup = new THREE.Group();
  leftEyeGroup.position.set(-0.056, 0.135, 0.142);
  head.add(leftEyeGroup);
  const rightEyeGroup = new THREE.Group();
  rightEyeGroup.position.set(0.056, 0.135, 0.142);
  head.add(rightEyeGroup);

  for (const eg of [leftEyeGroup, rightEyeGroup]) {
    addMesh(eg, trackGeo(new THREE.SphereGeometry(0.027, 14, 14)), eyeWhiteMat, [0, 0, 0], undefined, [1.05, 1.2, 0.4]);
    addMesh(eg, trackGeo(new THREE.SphereGeometry(0.02, 14, 14)), irisMat, [0, -0.002, 0.009], undefined, [1.0, 1.15, 0.35]);
    addMesh(eg, trackGeo(new THREE.SphereGeometry(0.01, 10, 10)), pupilMat, [0, -0.002, 0.015], undefined, [1, 1, 0.3]);
    addMesh(eg, trackGeo(new THREE.SphereGeometry(0.006, 8, 8)), eyeWhiteMat, [0.007, 0.009, 0.017]);
  }

  // Eyebrows
  const leftBrow = addMesh(head, trackGeo(new THREE.BoxGeometry(0.052, 0.009, 0.01)), browMat, [-0.056, 0.185, 0.148]);
  const rightBrow = addMesh(head, trackGeo(new THREE.BoxGeometry(0.052, 0.009, 0.01)), browMat, [0.056, 0.185, 0.148]);

  // Mouth
  const mouth = addMesh(head, trackGeo(new THREE.SphereGeometry(0.018, 12, 10)), mouthMat, [0, 0.068, 0.146], undefined, [1.3, 0.35, 0.35]);

  // Arms helper
  const buildArm = (side: -1 | 1) => {
    const prefix = side < 0 ? "left" : "right";
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.14, 0.06, 0);
    upperChest.add(shoulder);
    bones.set(`${prefix}Shoulder` as VrmBoneName, shoulder);

    const upperArm = new THREE.Group();
    upperArm.position.set(side * 0.055, -0.01, 0);
    shoulder.add(upperArm);
    bones.set(`${prefix}UpperArm` as VrmBoneName, upperArm);
    addMesh(upperArm, trackGeo(new THREE.CapsuleGeometry(0.044, 0.2, 8, 12)), outfitMainMat, [0, -0.12, 0]);

    const lowerArm = new THREE.Group();
    lowerArm.position.set(0, -0.24, 0);
    upperArm.add(lowerArm);
    bones.set(`${prefix}LowerArm` as VrmBoneName, lowerArm);
    addMesh(lowerArm, trackGeo(new THREE.CapsuleGeometry(0.036, 0.19, 8, 12)), skinMat, [0, -0.11, 0]);
    addMesh(lowerArm, trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.04, 12)), outfitAccentMat, [0, -0.02, 0]);

    const hand = new THREE.Group();
    hand.position.set(0, -0.23, 0);
    lowerArm.add(hand);
    bones.set(`${prefix}Hand` as VrmBoneName, hand);
    addMesh(hand, trackGeo(new THREE.SphereGeometry(0.042, 12, 12)), skinMat, [0, -0.02, 0], undefined, [0.85, 1.1, 0.65]);
  };
  buildArm(-1);
  buildArm(1);

  // Legs helper
  const buildLeg = (side: -1 | 1) => {
    const prefix = side < 0 ? "left" : "right";
    const upperLeg = new THREE.Group();
    upperLeg.position.set(side * 0.095, -0.08, 0);
    hips.add(upperLeg);
    bones.set(`${prefix}UpperLeg` as VrmBoneName, upperLeg);
    addMesh(upperLeg, trackGeo(new THREE.CapsuleGeometry(0.058, 0.3, 8, 14)), skinMat, [0, -0.19, 0]);

    const lowerLeg = new THREE.Group();
    lowerLeg.position.set(0, -0.4, 0);
    upperLeg.add(lowerLeg);
    bones.set(`${prefix}LowerLeg` as VrmBoneName, lowerLeg);
    addMesh(lowerLeg, trackGeo(new THREE.CapsuleGeometry(0.046, 0.32, 8, 14)), outfitMainMat, [0, -0.19, 0]);

    const foot = new THREE.Group();
    foot.position.set(0, -0.4, 0);
    lowerLeg.add(foot);
    bones.set(`${prefix}Foot` as VrmBoneName, foot);
    addMesh(foot, trackGeo(new THREE.BoxGeometry(0.085, 0.065, 0.18)), outfitMainMat, [0, -0.01, 0.04]);
    addMesh(foot, trackGeo(new THREE.BoxGeometry(0.09, 0.02, 0.19)), outfitAccentMat, [0, -0.035, 0.04]);
  };
  buildLeg(-1);
  buildLeg(1);

  let currentExpr: ExpressionPresetName = "neutral";
  let blinkAmount = 0;
  let mouthOpen = 0;

  const updateFace = () => {
    const blinkScaleY = Math.max(0.08, 1 - blinkAmount * 0.92);
    let eyeScaleY = blinkScaleY;
    let mouthScaleX = 1.25;
    let mouthScaleY = 0.32 + mouthOpen * 0.95;

    leftBrow.rotation.z = 0;
    rightBrow.rotation.z = 0;
    leftBrow.position.y = 0.185;
    rightBrow.position.y = 0.185;

    switch (currentExpr) {
      case "happy":
        eyeScaleY = Math.max(0.15, blinkScaleY * 0.72);
        mouthScaleX = 1.65;
        mouthScaleY = 0.55 + mouthOpen * 0.75;
        leftBrow.position.y = 0.192;
        rightBrow.position.y = 0.192;
        break;
      case "angry":
        leftBrow.rotation.z = -0.32;
        rightBrow.rotation.z = 0.32;
        leftBrow.position.y = 0.178;
        rightBrow.position.y = 0.178;
        mouthScaleX = 1.05;
        break;
      case "sad":
        leftBrow.rotation.z = 0.28;
        rightBrow.rotation.z = -0.28;
        leftBrow.position.y = 0.182;
        rightBrow.position.y = 0.182;
        mouthScaleX = 0.85;
        break;
      case "surprised":
        eyeScaleY = Math.max(0.2, blinkScaleY * 1.18);
        leftBrow.position.y = 0.198;
        rightBrow.position.y = 0.198;
        mouthScaleX = 0.85;
        mouthScaleY = 0.95 + mouthOpen * 0.4;
        break;
      case "relaxed":
        eyeScaleY = Math.max(0.12, blinkScaleY * 0.5);
        mouthScaleX = 1.35;
        break;
      default:
        break;
    }

    leftEyeGroup.scale.set(1, eyeScaleY, 1);
    rightEyeGroup.scale.set(1, eyeScaleY, 1);
    mouth.scale.set(mouthScaleX, mouthScaleY, 0.35);
  };

  updateFace();

  return {
    root,
    getBone: (name) => bones.get(name) ?? null,
    getExpression: () => currentExpr,
    setExpression: (preset) => {
      currentExpr = preset;
      updateFace();
    },
    setBlink: (amount) => {
      blinkAmount = THREE.MathUtils.clamp(amount, 0, 1);
      updateFace();
    },
    setMouthOpen: (amount) => {
      mouthOpen = THREE.MathUtils.clamp(amount, 0, 1);
      updateFace();
    },
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    }
  };
}
