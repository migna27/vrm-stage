import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  getBuiltinScenePropMeta,
  type AssetEntry,
  type BuiltinScenePropId,
  type PropStateMode,
  type SceneCollider,
  type SceneProp
} from "@vrmstage/project-schema";
import { ShaderRegistry } from "../shaders/ShaderRegistry.js";

/**
 * Converts visible solid scene props into centered AABB colliders for SimplePhysicsWorld.
 * These colliders are merged transiently during physics configuration so scene.physics.colliders
 * is never mutated or duplicated.
 */
export function buildSolidPropColliders(props: SceneProp[]): SceneCollider[] {
  const result: SceneCollider[] = [];
  for (const prop of props) {
    if (!prop.visible || !prop.solid) continue;
    const baseSize =
      prop.colliderSize ??
      (prop.kind === "builtin_prop"
        ? getBuiltinScenePropMeta(prop.builtinProp).defaultColliderSize
        : [1, 1, 1]);
    const sx = Math.max(0.2, Math.abs(baseSize[0]) * Math.max(0.05, Math.abs(prop.scale[0] || 1)));
    const sy = Math.max(0.2, Math.abs(baseSize[1]) * Math.max(0.05, Math.abs(prop.scale[1] || 1)));
    const sz = Math.max(0.2, Math.abs(baseSize[2]) * Math.max(0.05, Math.abs(prop.scale[2] || 1)));
    result.push({
      id: `__prop_col_${prop.id}`,
      name: prop.name,
      shape: "box",
      position: [prop.position[0], prop.position[1] + sy * 0.5, prop.position[2]],
      size: [sx, sy, sz]
    });
  }
  return result;
}

export interface BuiltinPropMeshResult {
  root: THREE.Group;
  animated?: THREE.Object3D;
  animMode?: "bob" | "spin";
  animBaseY?: number;
  lidPivot?: THREE.Object3D;
  glowMaterials?: THREE.MeshStandardMaterial[];
}

/**
 * Builds stylized procedural 3D meshes resting on y = 0 for all 8 built-in scene props.
 * Headless-safe: does not touch window or document.
 */
export function createBuiltinScenePropMesh(
  propId: BuiltinScenePropId,
  colorHex?: string
): BuiltinPropMeshResult {
  const meta = getBuiltinScenePropMeta(propId);
  const primaryHex = colorHex || meta.defaultColor;
  const root = new THREE.Group();
  root.name = `BuiltinProp_${propId}`;

  let animated: THREE.Object3D | undefined;
  let animMode: "bob" | "spin" | undefined;
  let animBaseY: number | undefined;
  let lidPivot: THREE.Object3D | undefined;
  let glowMaterials: THREE.MeshStandardMaterial[] | undefined;

  const primaryMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    roughness: 0.55,
    metalness: 0.15
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: "#d4af37",
    roughness: 0.3,
    metalness: 0.78
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: "#64748b",
    roughness: 0.85,
    metalness: 0.08
  });
  const woodDarkMat = new THREE.MeshStandardMaterial({
    color: "#5c3a21",
    roughness: 0.82,
    metalness: 0.05
  });

  switch (propId) {
    case "chest": {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.44, 0.58), primaryMat);
      base.position.set(0, 0.22, 0);
      root.add(base);

      const innerGlowMat = new THREE.MeshStandardMaterial({
        color: "#fbbf24",
        emissive: "#fbbf24",
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.6
      });
      const treasure = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.06, 0.5), innerGlowMat);
      treasure.position.set(0, 0.41, 0);
      root.add(treasure);
      glowMaterials = [innerGlowMat];

      const bandL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.47, 0.61), metalMat);
      bandL.position.set(-0.28, 0.24, 0);
      root.add(bandL);
      const bandR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.47, 0.61), metalMat);
      bandR.position.set(0.28, 0.24, 0);
      root.add(bandR);

      // Rear hinge pivot so negative X rotation opens the lid backward cleanly
      const hinge = new THREE.Group();
      hinge.name = "ChestLidPivot";
      hinge.position.set(0, 0.44, -0.29);

      const lid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.29, 0.29, 0.9, 12, 1, false, 0, Math.PI),
        primaryMat
      );
      lid.rotation.z = Math.PI / 2;
      lid.rotation.y = Math.PI / 2;
      lid.position.set(0, 0, 0.29);
      hinge.add(lid);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.93, 0.05, 0.61), metalMat);
      trim.position.set(0, 0, 0.29);
      hinge.add(trim);

      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.06), metalMat);
      clasp.position.set(0, -0.02, 0.59);
      hinge.add(clasp);

      root.add(hinge);
      lidPivot = hinge;
      break;
    }

    case "crystal": {
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.26, 6), stoneMat);
      pedestal.position.set(0, 0.13, 0);
      root.add(pedestal);

      const glowMat = new THREE.MeshStandardMaterial({
        color: primaryHex,
        emissive: primaryHex,
        emissiveIntensity: 0.65,
        roughness: 0.15,
        metalness: 0.2,
        transparent: true,
        opacity: 0.92
      });
      const cluster = new THREE.Group();
      cluster.position.set(0, 0.9, 0);

      const mainShard = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), glowMat);
      mainShard.scale.set(0.85, 2.0, 0.85);
      cluster.add(mainShard);

      const sideA = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), glowMat);
      sideA.scale.set(0.7, 1.5, 0.7);
      sideA.position.set(0.22, -0.18, 0.08);
      sideA.rotation.z = -0.35;
      cluster.add(sideA);

      const sideB = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), glowMat);
      sideB.scale.set(0.7, 1.4, 0.7);
      sideB.position.set(-0.2, -0.22, -0.06);
      sideB.rotation.z = 0.4;
      cluster.add(sideB);

      root.add(cluster);
      animated = cluster;
      animMode = "bob";
      animBaseY = 0.9;
      glowMaterials = [glowMat];
      break;
    }

    case "lantern": {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.14, 6), stoneMat);
      base.position.set(0, 0.07, 0);
      root.add(base);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.09, 0.92, 6), stoneMat);
      post.position.set(0, 0.6, 0);
      root.add(post);

      const shelf = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.1, 6), stoneMat);
      shelf.position.set(0, 1.09, 0);
      root.add(shelf);

      const lampMat = new THREE.MeshStandardMaterial({
        color: primaryHex,
        emissive: primaryHex,
        emissiveIntensity: 0.9,
        roughness: 0.35,
        metalness: 0.05
      });
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.28, 6), lampMat);
      lamp.position.set(0, 1.28, 0);
      root.add(lamp);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 6), stoneMat);
      roof.position.set(0, 1.5, 0);
      root.add(roof);

      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), stoneMat);
      finial.position.set(0, 1.64, 0);
      root.add(finial);
      glowMaterials = [lampMat];
      break;
    }

    case "pillar": {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 0.84), primaryMat);
      plinth.position.set(0, 0.11, 0);
      root.add(plinth);

      const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.14, 16), primaryMat);
      baseRing.position.set(0, 0.29, 0);
      root.add(baseRing);

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 1.94, 14), primaryMat);
      shaft.position.set(0, 1.33, 0);
      root.add(shaft);

      const capRing = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.3, 0.16, 16), primaryMat);
      capRing.position.set(0, 2.38, 0);
      root.add(capRing);

      const abacus = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.16, 0.86), primaryMat);
      abacus.position.set(0, 2.54, 0);
      root.add(abacus);
      break;
    }

    case "crate": {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.84, 0.84), primaryMat);
      box.position.set(0, 0.42, 0);
      root.add(box);

      const topFrame = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.9), woodDarkMat);
      topFrame.position.set(0, 0.8, 0);
      root.add(topFrame);

      const bottomFrame = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.9), woodDarkMat);
      bottomFrame.position.set(0, 0.04, 0);
      root.add(bottomFrame);

      const cornerOffsets: [number, number][] = [
        [-0.41, -0.41],
        [0.41, -0.41],
        [-0.41, 0.41],
        [0.41, 0.41]
      ];
      for (const [cx, cz] of cornerOffsets) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.86, 0.08), woodDarkMat);
        post.position.set(cx, 0.43, cz);
        root.add(post);
      }

      const diag = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.05), woodDarkMat);
      diag.position.set(0, 0.42, 0.42);
      diag.rotation.z = Math.PI / 4;
      root.add(diag);
      break;
    }

    case "table": {
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.78), primaryMat);
      top.position.set(0, 0.78, 0);
      root.add(top);

      const apron = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.12, 0.64), woodDarkMat);
      apron.position.set(0, 0.68, 0);
      root.add(apron);

      const legOffsets: [number, number][] = [
        [-0.55, -0.29],
        [0.55, -0.29],
        [-0.55, 0.29],
        [0.55, 0.29]
      ];
      for (const [lx, lz] of legOffsets) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.74, 0.08), woodDarkMat);
        leg.position.set(lx, 0.37, lz);
        root.add(leg);
      }
      break;
    }

    case "portal": {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.2, 0.56), stoneMat);
      plinth.position.set(0, 0.1, 0);
      root.add(plinth);

      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.12, 12, 28), stoneMat);
      arch.position.set(0, 1.06, 0);
      root.add(arch);

      const vortexMat = new THREE.MeshStandardMaterial({
        color: primaryHex,
        emissive: primaryHex,
        emissiveIntensity: 0.95,
        roughness: 0.15,
        metalness: 0.1,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide
      });

      const innerGroup = new THREE.Group();
      innerGroup.position.set(0, 1.06, 0);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.64, 28), vortexMat);
      innerGroup.add(disc);
      const runeRing = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.03, 8, 24), metalMat);
      runeRing.position.set(0, 0, 0.02);
      innerGroup.add(runeRing);
      const runeRingBack = runeRing.clone();
      runeRingBack.position.set(0, 0, -0.02);
      innerGroup.add(runeRingBack);

      root.add(innerGroup);
      animated = innerGroup;
      animMode = "spin";
      glowMaterials = [vortexMat];
      break;
    }

    case "tree_sakura": {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 1.5, 10), woodDarkMat);
      trunk.position.set(0, 0.75, 0);
      root.add(trunk);

      const branchA = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.72, 8), woodDarkMat);
      branchA.position.set(0.26, 1.38, 0.08);
      branchA.rotation.z = -0.68;
      root.add(branchA);

      const branchB = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.09, 0.65, 8), woodDarkMat);
      branchB.position.set(-0.24, 1.32, -0.08);
      branchB.rotation.z = 0.62;
      root.add(branchB);

      const blossomMat = new THREE.MeshStandardMaterial({
        color: primaryHex,
        roughness: 0.72,
        metalness: 0.02
      });
      const canopyPuffs: [number, number, number, number][] = [
        [0, 2.08, 0, 0.62],
        [0.48, 1.84, 0.14, 0.44],
        [-0.46, 1.78, -0.1, 0.46],
        [0.18, 1.9, -0.4, 0.42],
        [-0.18, 1.94, 0.36, 0.4]
      ];
      for (const [px, py, pz, r] of canopyPuffs) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), blossomMat);
        puff.position.set(px, py, pz);
        puff.scale.set(1.12, 0.82, 1.05);
        root.add(puff);
      }
      break;
    }
  }

  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return { root, animated, animMode, animBaseY, lidPivot, glowMaterials };
}

interface MountedSceneProp {
  id: string;
  pivot: THREE.Group;
  content: THREE.Object3D | null;
  sourceSig: string;
  shaderSig: string;
  loadToken: number;
  baseVisible: boolean;
  authoredInitialState: PropStateMode;
  runtimeState: PropStateMode;
  animated?: THREE.Object3D;
  animMode?: "bob" | "spin";
  animBaseY?: number;
  lidPivot?: THREE.Object3D;
  glowMaterials?: THREE.MeshStandardMaterial[];
  baseEmissiveIntensities?: number[];
  openProgress: number;
  pulseTimer: number;
}

function disposeObjectResources(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const collect = (mat: THREE.Material | THREE.Material[] | undefined) => {
      if (!mat) return;
      if (Array.isArray(mat)) {
        for (const m of mat) materials.add(m);
      } else {
        materials.add(mat);
      }
    };
    collect(mesh.material);
    collect(mesh.userData?.__vrmStageOriginalMaterial as THREE.Material | THREE.Material[] | undefined);
  });
  for (const g of geometries) g.dispose();
  for (const m of materials) m.dispose();
}

const CHEST_OPEN_ANGLE_RAD = Math.PI * 0.58;

/**
 * Manages interactive 3D scene props (8 built-in stylized meshes + GLB asset props).
 * Supports per-prop shader overrides, raycasting handles, animated state transitions, and race-safe GLB loading.
 */
export class ScenePropManager {
  private readonly group = new THREE.Group();
  private readonly mounted = new Map<string, MountedSceneProp>();
  private readonly gltfLoader = new GLTFLoader();
  private readonly shaderRegistry: ShaderRegistry;
  private readonly onError?: (message: string) => void;

  constructor(
    scene: THREE.Scene,
    shaderRegistry: ShaderRegistry,
    onError?: (message: string) => void
  ) {
    this.shaderRegistry = shaderRegistry;
    this.onError = onError;
    this.group.name = "VRMStageSceneProps";
    scene.add(this.group);
  }

  syncProps(props: SceneProp[], assets: AssetEntry[]): void {
    const assetById = new Map(assets.map((a) => [a.id, a]));
    const activeIds = new Set<string>();

    for (const prop of props) {
      activeIds.add(prop.id);
      const initialState: PropStateMode = prop.initialState ?? "default";
      let entry = this.mounted.get(prop.id);
      if (!entry) {
        const pivot = new THREE.Group();
        pivot.name = `SceneProp_${prop.id}`;
        pivot.userData = { pickKind: "prop", id: prop.id };
        this.group.add(pivot);
        entry = {
          id: prop.id,
          pivot,
          content: null,
          sourceSig: "",
          shaderSig: "",
          loadToken: 0,
          baseVisible: prop.visible,
          authoredInitialState: initialState,
          runtimeState: initialState,
          openProgress: initialState === "open" ? 1 : 0,
          pulseTimer: 0
        };
        this.mounted.set(prop.id, entry);
      } else if (entry.authoredInitialState !== initialState) {
        entry.authoredInitialState = initialState;
        entry.runtimeState = initialState;
        entry.openProgress = initialState === "open" ? 1 : 0;
        if (entry.lidPivot) {
          entry.lidPivot.rotation.x = -entry.openProgress * CHEST_OPEN_ANGLE_RAD;
        }
      }

      entry.baseVisible = prop.visible;
      entry.pivot.visible = entry.runtimeState === "hidden" ? false : prop.visible;
      entry.pivot.position.set(prop.position[0], prop.position[1], prop.position[2]);
      entry.pivot.rotation.set(
        THREE.MathUtils.degToRad(prop.rotationDeg[0]),
        THREE.MathUtils.degToRad(prop.rotationDeg[1]),
        THREE.MathUtils.degToRad(prop.rotationDeg[2])
      );
      entry.pivot.scale.set(
        Math.max(0.05, prop.scale[0] || 1),
        Math.max(0.05, prop.scale[1] || 1),
        Math.max(0.05, prop.scale[2] || 1)
      );

      const glbAsset = prop.kind === "glb_asset" && prop.assetId ? assetById.get(prop.assetId) : undefined;
      const sourceSig =
        prop.kind === "builtin_prop"
          ? `builtin:${prop.builtinProp ?? "chest"}:${prop.color ?? ""}`
          : `glb:${glbAsset?.id ?? "missing"}:${glbAsset?.url ?? ""}`;
      const shaderSig = JSON.stringify(prop.shaderOverride ?? null);

      if (entry.sourceSig !== sourceSig) {
        entry.sourceSig = sourceSig;
        entry.shaderSig = "";
        entry.loadToken += 1;
        this.clearEntryContent(entry);

        if (prop.kind === "builtin_prop") {
          const built = createBuiltinScenePropMesh(prop.builtinProp ?? "chest", prop.color);
          entry.content = built.root;
          entry.animated = built.animated;
          entry.animMode = built.animMode;
          entry.animBaseY = built.animBaseY;
          entry.lidPivot = built.lidPivot;
          entry.glowMaterials = built.glowMaterials;
          entry.baseEmissiveIntensities = built.glowMaterials?.map((m) => m.emissiveIntensity);
          entry.openProgress = entry.runtimeState === "open" ? 1 : 0;
          if (entry.lidPivot) {
            entry.lidPivot.rotation.x = -entry.openProgress * CHEST_OPEN_ANGLE_RAD;
          }
          entry.pivot.add(built.root);
          this.applyShader(entry, prop);
          entry.shaderSig = shaderSig;
        } else if (glbAsset?.url) {
          const token = entry.loadToken;
          const targetEntry = entry;
          const propSnapshot = prop;
          this.gltfLoader.load(
            glbAsset.url,
            (gltf) => {
              if (this.mounted.get(targetEntry.id) !== targetEntry || targetEntry.loadToken !== token) {
                disposeObjectResources(gltf.scene);
                return;
              }
              gltf.scene.traverse((obj) => {
                if ((obj as THREE.Mesh).isMesh) {
                  obj.castShadow = true;
                  obj.receiveShadow = true;
                }
              });
              this.clearEntryContent(targetEntry);
              targetEntry.content = gltf.scene;
              targetEntry.pivot.add(gltf.scene);
              this.applyShader(targetEntry, propSnapshot);
              targetEntry.shaderSig = JSON.stringify(propSnapshot.shaderOverride ?? null);
            },
            undefined,
            (err) => {
              if (this.mounted.get(targetEntry.id) !== targetEntry || targetEntry.loadToken !== token) {
                return;
              }
              this.onError?.(
                `No se pudo cargar el prop GLB '${propSnapshot.name}': ${String(err)}`
              );
            }
          );
        } else {
          // Placeholder box when GLB asset reference is missing
          const fallback = new THREE.Mesh(
            new THREE.BoxGeometry(0.8, 0.8, 0.8),
            new THREE.MeshStandardMaterial({
              color: "#a855f7",
              wireframe: true
            })
          );
          fallback.position.set(0, 0.4, 0);
          entry.content = fallback;
          entry.pivot.add(fallback);
        }
      } else if (entry.content && entry.shaderSig !== shaderSig) {
        this.applyShader(entry, prop);
        entry.shaderSig = shaderSig;
      }
    }

    for (const [id, entry] of this.mounted.entries()) {
      if (!activeIds.has(id)) {
        entry.loadToken += 1;
        this.clearEntryContent(entry);
        this.group.remove(entry.pivot);
        this.mounted.delete(id);
      }
    }
  }

  setPropState(propId: string, state: PropStateMode): boolean {
    const entry = this.mounted.get(propId);
    if (!entry) return false;
    entry.runtimeState = state;
    entry.pivot.visible = state === "hidden" ? false : entry.baseVisible;
    entry.pulseTimer = 1.0;
    return true;
  }

  getPropState(propId: string): PropStateMode | null {
    return this.mounted.get(propId)?.runtimeState ?? null;
  }

  exportStates(): Record<string, PropStateMode> {
    const out: Record<string, PropStateMode> = {};
    for (const [id, entry] of this.mounted.entries()) {
      out[id] = entry.runtimeState;
    }
    return out;
  }

  importStates(states: Record<string, PropStateMode> | undefined): void {
    this.resetStates();
    if (!states) return;
    for (const [id, state] of Object.entries(states)) {
      const entry = this.mounted.get(id);
      if (!entry) continue;
      entry.runtimeState = state;
      entry.pivot.visible = state === "hidden" ? false : entry.baseVisible;
      entry.openProgress = state === "open" ? 1 : 0;
      if (entry.lidPivot) {
        entry.lidPivot.rotation.x = -entry.openProgress * CHEST_OPEN_ANGLE_RAD;
      }
    }
  }

  resetStates(): void {
    for (const entry of this.mounted.values()) {
      entry.runtimeState = entry.authoredInitialState;
      entry.pivot.visible = entry.runtimeState === "hidden" ? false : entry.baseVisible;
      entry.openProgress = entry.runtimeState === "open" ? 1 : 0;
      entry.pulseTimer = 0;
      if (entry.lidPivot) {
        entry.lidPivot.rotation.x = -entry.openProgress * CHEST_OPEN_ANGLE_RAD;
      }
      if (entry.content) {
        entry.content.scale.set(1, 1, 1);
      }
      if (entry.glowMaterials && entry.baseEmissiveIntensities) {
        entry.glowMaterials.forEach((mat, i) => {
          mat.emissiveIntensity = entry.baseEmissiveIntensities?.[i] ?? mat.emissiveIntensity;
        });
      }
    }
  }

  getEffectiveSolidProps(authoredProps: SceneProp[]): SceneProp[] {
    return authoredProps.map((prop) => {
      const entry = this.mounted.get(prop.id);
      if (!entry) return prop;
      const effectiveVisible = entry.runtimeState === "hidden" ? false : prop.visible;
      return effectiveVisible === prop.visible ? prop : { ...prop, visible: effectiveVisible };
    });
  }

  private applyShader(entry: MountedSceneProp, prop: SceneProp): void {
    if (!entry.content) return;
    if (prop.shaderOverride && prop.shaderOverride.preset !== "original") {
      this.shaderRegistry.applyToObject(entry.content, prop.shaderOverride);
    } else {
      this.shaderRegistry.applyToObject(entry.content, undefined);
    }
  }

  private clearEntryContent(entry: MountedSceneProp): void {
    if (!entry.content) return;
    this.shaderRegistry.applyToObject(entry.content, undefined);
    entry.pivot.remove(entry.content);
    disposeObjectResources(entry.content);
    entry.content = null;
    entry.animated = undefined;
    entry.animMode = undefined;
    entry.animBaseY = undefined;
    entry.lidPivot = undefined;
    entry.glowMaterials = undefined;
    entry.baseEmissiveIntensities = undefined;
  }

  update(elapsedSec: number, dt = 1 / 60): void {
    const safeDt = Math.max(0.001, Math.min(0.25, dt));
    const lerpAlpha = Math.min(1, safeDt * 8);

    for (const entry of this.mounted.values()) {
      if (!entry.pivot.visible) continue;

      if (entry.lidPivot) {
        const targetOpen = entry.runtimeState === "open" ? 1 : 0;
        entry.openProgress = THREE.MathUtils.lerp(entry.openProgress, targetOpen, lerpAlpha);
        if (Math.abs(entry.openProgress - targetOpen) < 0.002) {
          entry.openProgress = targetOpen;
        }
        entry.lidPivot.rotation.x = -entry.openProgress * CHEST_OPEN_ANGLE_RAD;
      }

      if (entry.animated) {
        const speedMult = entry.runtimeState === "activated" ? 2.1 : 1.0;
        if (entry.animMode === "bob") {
          const baseY = entry.animBaseY ?? entry.animated.position.y;
          entry.animated.position.y = baseY + Math.sin(elapsedSec * 2.2 * speedMult) * 0.08;
          entry.animated.rotation.y = elapsedSec * 0.65 * speedMult;
        } else if (entry.animMode === "spin") {
          entry.animated.rotation.z = elapsedSec * 0.85 * speedMult;
        }
      }

      if (entry.glowMaterials && entry.baseEmissiveIntensities) {
        const isActivated = entry.runtimeState === "activated";
        for (let i = 0; i < entry.glowMaterials.length; i++) {
          const base = entry.baseEmissiveIntensities[i] ?? 0.8;
          entry.glowMaterials[i].emissiveIntensity = isActivated
            ? base * (1.7 + 0.45 * Math.sin(elapsedSec * 5))
            : base;
        }
      }

      if (entry.pulseTimer > 0 && entry.content) {
        entry.pulseTimer = Math.max(0, entry.pulseTimer - safeDt * 2.4);
        const s = 1 + Math.sin(entry.pulseTimer * Math.PI) * 0.08;
        entry.content.scale.set(s, s, s);
        if (entry.pulseTimer === 0) {
          entry.content.scale.set(1, 1, 1);
        }
      }
    }
  }

  getPropObject(propId: string): THREE.Object3D | null {
    return this.mounted.get(propId)?.pivot ?? null;
  }

  getLidPivot(propId: string): THREE.Object3D | null {
    return this.mounted.get(propId)?.lidPivot ?? null;
  }

  getPickableHandles(): THREE.Object3D[] {
    const handles: THREE.Object3D[] = [];
    for (const entry of this.mounted.values()) {
      if (entry.pivot.visible) {
        handles.push(entry.pivot);
      }
    }
    return handles;
  }

  getPropCount(): number {
    return this.mounted.size;
  }

  dispose(): void {
    for (const entry of this.mounted.values()) {
      entry.loadToken += 1;
      this.clearEntryContent(entry);
      this.group.remove(entry.pivot);
    }
    this.mounted.clear();
    this.group.parent?.remove(this.group);
  }
}
