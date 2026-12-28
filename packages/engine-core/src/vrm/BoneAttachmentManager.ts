import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type {
  AssetEntry,
  BoneAttachment,
  BuiltinAccessoryId,
  VrmBoneName
} from "@vrmstage/project-schema";
import { ShaderRegistry } from "../shaders/ShaderRegistry.js";
import { ParticleEmitterInstance } from "../particles/ParticleSystem.js";
import { AccessorySpringSolver } from "../physics/PhysicsWorld.js";

export const BUILTIN_ACCESSORY_LIST: {
  id: BuiltinAccessoryId;
  label: string;
  defaultBone: VrmBoneName;
  defaultPos: [number, number, number];
}[] = [
  { id: "halo", label: "Halo Energético", defaultBone: "head", defaultPos: [0, 0.34, -0.02] },
  { id: "wings", label: "Alas Estilizadas", defaultBone: "chest", defaultPos: [0, 0.08, -0.15] },
  { id: "energy_sword", label: "Espada de Energía", defaultBone: "rightHand", defaultPos: [0, -0.02, 0.08] },
  { id: "horns", label: "Cuernos Demonio/Dragón", defaultBone: "head", defaultPos: [0, 0.24, 0.04] },
  { id: "cat_ears", label: "Orejas de Gato (Neko)", defaultBone: "head", defaultPos: [0, 0.25, 0.0] },
  { id: "visor", label: "Visor Cyberpunk", defaultBone: "head", defaultPos: [0, 0.14, 0.14] },
  { id: "floating_orb", label: "Orbe Mágico Flotante", defaultBone: "leftShoulder", defaultPos: [-0.28, 0.24, -0.05] },
  { id: "cape_ribbon", label: "Cinta / Capa Trasera", defaultBone: "chest", defaultPos: [0, 0.06, -0.14] }
];

function createBuiltinAccessoryMesh(prop: BuiltinAccessoryId): THREE.Group {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: "#38bdf8",
    roughness: 0.25,
    metalness: 0.4,
    emissive: "#0284c7",
    emissiveIntensity: 0.4
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: "#e2e8f0",
    roughness: 0.2,
    metalness: 0.75
  });

  switch (prop) {
    case "halo": {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.016, 14, 36), baseMat);
      ring.rotation.x = Math.PI / 2;
      group.add(ring);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.007, 10, 28), accentMat);
      inner.rotation.x = Math.PI / 2;
      group.add(inner);
      break;
    }
    case "wings": {
      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0);
      wingShape.quadraticCurveTo(0.32, 0.26, 0.62, 0.18);
      wingShape.quadraticCurveTo(0.45, -0.02, 0.5, -0.18);
      wingShape.quadraticCurveTo(0.24, -0.16, 0.02, -0.28);
      wingShape.closePath();
      const geo = new THREE.ExtrudeGeometry(wingShape, {
        depth: 0.02,
        bevelEnabled: true,
        bevelSize: 0.01,
        bevelThickness: 0.01,
        bevelSegments: 2
      });
      const rightWing = new THREE.Mesh(geo, baseMat);
      rightWing.position.set(0.06, 0, 0);
      rightWing.rotation.y = -0.38;
      group.add(rightWing);

      const leftWing = new THREE.Mesh(geo, baseMat);
      leftWing.scale.x = -1;
      leftWing.position.set(-0.06, 0, 0);
      leftWing.rotation.y = 0.38;
      group.add(leftWing);
      break;
    }
    case "energy_sword": {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.2, 12), accentMat);
      handle.rotation.x = Math.PI / 2;
      group.add(handle);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.03), accentMat);
      guard.position.set(0, 0, 0.1);
      group.add(guard);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.014, 0.78), baseMat);
      blade.position.set(0, 0, 0.5);
      group.add(blade);
      break;
    }
    case "horns": {
      const geo = new THREE.ConeGeometry(0.036, 0.18, 12);
      const left = new THREE.Mesh(geo, baseMat);
      left.position.set(-0.09, 0.06, 0);
      left.rotation.set(0.25, 0, 0.45);
      group.add(left);
      const right = new THREE.Mesh(geo, baseMat);
      right.position.set(0.09, 0.06, 0);
      right.rotation.set(0.25, 0, -0.45);
      group.add(right);
      break;
    }
    case "cat_ears": {
      const geo = new THREE.ConeGeometry(0.055, 0.12, 4);
      const left = new THREE.Mesh(geo, baseMat);
      left.position.set(-0.1, 0.04, 0);
      left.rotation.z = 0.32;
      group.add(left);
      const right = new THREE.Mesh(geo, baseMat);
      right.position.set(0.1, 0.04, 0);
      right.rotation.z = -0.32;
      group.add(right);
      break;
    }
    case "visor": {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.165, 0.165, 0.055, 24, 1, true, -Math.PI * 0.38, Math.PI * 0.76),
        baseMat
      );
      band.position.set(0, 0, -0.12);
      group.add(band);
      break;
    }
    case "floating_orb": {
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 1), baseMat);
      group.add(core);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.01, 8, 24), accentMat);
      ring.rotation.x = Math.PI / 3;
      group.add(ring);
      break;
    }
    case "cape_ribbon": {
      const geo = new THREE.BoxGeometry(0.36, 0.62, 0.02);
      geo.translate(0, -0.31, 0);
      const cape = new THREE.Mesh(geo, baseMat);
      cape.rotation.x = 0.18;
      group.add(cape);
      break;
    }
  }

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return group;
}

interface MountedAttachment {
  id: string;
  signature: string;
  pivot: THREE.Group;
  baseEuler: THREE.Euler;
  config: BoneAttachment;
  springSolver: AccessorySpringSolver;
  emitter?: ParticleEmitterInstance;
  light?: THREE.Light;
  content?: THREE.Object3D;
}

/**
 * Manages arbitrary bone attachments (GLB models, built-in props, particle emitters, dynamic lights)
 * with shader overrides and secondary spring physics on any VRM character.
 */
export class BoneAttachmentManager {
  private mounted = new Map<string, MountedAttachment>();
  private gltfLoader = new GLTFLoader();
  private shaderRegistry: ShaderRegistry;

  constructor(shaderRegistry: ShaderRegistry) {
    this.shaderRegistry = shaderRegistry;
  }

  private getSignature(att: BoneAttachment, assetUrl?: string): string {
    return JSON.stringify({
      bone: att.bone,
      kind: att.kind,
      builtinProp: att.builtinProp,
      assetUrl,
      particles: att.particles,
      light: att.light
    });
  }

  sync(
    attachments: BoneAttachment[],
    getBone: (name: VrmBoneName) => THREE.Object3D | null,
    fallbackRoot: THREE.Object3D,
    assets: AssetEntry[],
    onError?: (msg: string) => void
  ): void {
    const incomingIds = new Set(attachments.map((a) => a.id));

    // Remove deleted attachments
    for (const [id, entry] of this.mounted.entries()) {
      if (!incomingIds.has(id)) {
        this.disposeMounted(entry);
        this.mounted.delete(id);
      }
    }

    for (const att of attachments) {
      const asset = att.assetId ? assets.find((a) => a.id === att.assetId) : undefined;
      const sig = this.getSignature(att, asset?.url);
      const existing = this.mounted.get(att.id);

      if (existing && existing.signature === sig) {
        // Fast in-place update of transform, visibility, shader & physics
        existing.config = att;
        existing.pivot.visible = att.visible;
        existing.pivot.position.set(att.position[0], att.position[1], att.position[2]);
        existing.baseEuler.set(
          THREE.MathUtils.degToRad(att.rotationDeg[0]),
          THREE.MathUtils.degToRad(att.rotationDeg[1]),
          THREE.MathUtils.degToRad(att.rotationDeg[2])
        );
        if (!att.physics?.enabled) {
          existing.pivot.rotation.copy(existing.baseEuler);
        }
        existing.pivot.scale.set(att.scale[0], att.scale[1], att.scale[2]);
        if (existing.content && (att.kind === "builtin_prop" || att.kind === "glb_asset")) {
          this.shaderRegistry.applyToObject(existing.content, att.shaderOverride);
        }
        continue;
      }

      // Rebuild attachment when bone/kind/asset/particles/light structure changed
      if (existing) {
        this.disposeMounted(existing);
        this.mounted.delete(att.id);
      }

      const boneParent = getBone(att.bone) ?? fallbackRoot;
      const pivot = new THREE.Group();
      pivot.name = `Attachment_${att.id}`;
      pivot.visible = att.visible;
      pivot.position.set(att.position[0], att.position[1], att.position[2]);
      const baseEuler = new THREE.Euler(
        THREE.MathUtils.degToRad(att.rotationDeg[0]),
        THREE.MathUtils.degToRad(att.rotationDeg[1]),
        THREE.MathUtils.degToRad(att.rotationDeg[2])
      );
      pivot.rotation.copy(baseEuler);
      pivot.scale.set(att.scale[0], att.scale[1], att.scale[2]);
      boneParent.add(pivot);

      const entry: MountedAttachment = {
        id: att.id,
        signature: sig,
        pivot,
        baseEuler,
        config: att,
        springSolver: new AccessorySpringSolver()
      };

      if (att.kind === "builtin_prop") {
        const meshGroup = createBuiltinAccessoryMesh(att.builtinProp ?? "halo");
        pivot.add(meshGroup);
        entry.content = meshGroup;
        this.shaderRegistry.applyToObject(meshGroup, att.shaderOverride);
      } else if (att.kind === "particles" && att.particles) {
        const emitter = new ParticleEmitterInstance(att.particles, false);
        pivot.add(emitter.object);
        entry.emitter = emitter;
      } else if (att.kind === "light" && att.light) {
        const light =
          att.light.kind === "spot"
            ? new THREE.SpotLight(att.light.color, att.light.intensity, att.light.distance, Math.PI / 4, 0.4)
            : new THREE.PointLight(att.light.color, att.light.intensity, att.light.distance);
        pivot.add(light);
        // Subtle glowing bulb helper so user sees where the bone light sits
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.03, 10, 10),
          new THREE.MeshBasicMaterial({ color: att.light.color })
        );
        pivot.add(bulb);
        entry.light = light;
        entry.content = bulb;
      } else if (att.kind === "glb_asset" && asset?.url) {
        this.gltfLoader.load(
          asset.url,
          (gltf) => {
            if (!this.mounted.has(att.id) || this.mounted.get(att.id) !== entry) return;
            const model = gltf.scene;
            model.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                obj.castShadow = true;
                obj.receiveShadow = true;
              }
            });
            pivot.add(model);
            entry.content = model;
            this.shaderRegistry.applyToObject(model, entry.config.shaderOverride);
          },
          undefined,
          (err) => {
            onError?.(`Error cargando accesorio GLB '${asset.name}': ${String(err)}`);
          }
        );
      }

      this.mounted.set(att.id, entry);
    }
  }

  getAttachmentPivot(attachmentId: string): THREE.Object3D | null {
    return this.mounted.get(attachmentId)?.pivot ?? null;
  }

  update(dt: number, wind: THREE.Vector3): void {
    for (const entry of this.mounted.values()) {
      if (!entry.pivot.visible) continue;
      if (entry.config.physics) {
        entry.springSolver.step(entry.pivot, entry.baseEuler, entry.config.physics, wind, dt);
      }
      if (entry.emitter) {
        entry.emitter.update(dt, wind);
      }
    }
  }

  private disposeMounted(entry: MountedAttachment): void {
    entry.pivot.parent?.remove(entry.pivot);
    entry.emitter?.dispose();
    if (entry.content) {
      entry.content.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) {
          m.geometry?.dispose();
        }
      });
    }
  }

  dispose(): void {
    for (const entry of this.mounted.values()) {
      this.disposeMounted(entry);
    }
    this.mounted.clear();
  }
}
