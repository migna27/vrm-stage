import * as THREE from "three";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export type GizmoMode = "translate" | "rotate" | "scale";
export type GizmoSpace = "local" | "world";

export interface GizmoSnapConfig {
  enabled: boolean;
  translation: number;
  rotationDeg: number;
  scale: number;
}

export type GizmoTarget =
  | { kind: "character"; characterId: string }
  | { kind: "attachment"; characterId: string; attachmentId: string }
  | { kind: "light"; lightId: string }
  | { kind: "collider"; colliderId: string }
  | { kind: "trigger"; triggerId: string }
  | { kind: "prop"; propId: string }
  | null;

export interface GizmoTransformCommit {
  target: NonNullable<GizmoTarget>;
  position: [number, number, number];
  rotationDeg: [number, number, number];
  scale: [number, number, number];
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * Interactive 3D TransformControls wrapper for Three.js 0.175+.
 * Note: TransformControls extends Controls (not Object3D), so getHelper() is added to the scene.
 */
export class TransformGizmoController {
  private readonly controls: TransformControls;
  private readonly scene: THREE.Scene;
  private readonly orbitControls: OrbitControls;
  private readonly onCommit: (commit: GizmoTransformCommit) => void;
  private currentTarget: GizmoTarget = null;
  private currentObject: THREE.Object3D | null = null;
  private mode: GizmoMode = "translate";
  private space: GizmoSpace = "local";
  private snap: GizmoSnapConfig = {
    enabled: false,
    translation: 0.25,
    rotationDeg: 15,
    scale: 0.1
  };
  private size = 0.72;
  private dragging = false;

  constructor(
    camera: THREE.Camera,
    domElement: HTMLElement,
    scene: THREE.Scene,
    orbitControls: OrbitControls,
    onCommit: (commit: GizmoTransformCommit) => void
  ) {
    this.scene = scene;
    this.orbitControls = orbitControls;
    this.onCommit = onCommit;

    this.controls = new TransformControls(camera, domElement);
    this.controls.setSize(this.size);
    this.controls.setSpace(this.space);
    this.controls.setMode(this.mode);
    this.controls.enabled = false;

    const helper = this.controls.getHelper();
    helper.visible = false;
    helper.name = "VRMStageTransformGizmo";
    this.scene.add(helper);

    this.controls.addEventListener("dragging-changed", (event) => {
      const isDragging = Boolean(event.value);
      this.dragging = isDragging;
      this.orbitControls.enabled = !isDragging;

      if (!isDragging && this.currentTarget && this.currentObject) {
        const obj = this.currentObject;
        this.onCommit({
          target: this.currentTarget,
          position: [round3(obj.position.x), round3(obj.position.y), round3(obj.position.z)],
          rotationDeg: [
            round3(THREE.MathUtils.radToDeg(obj.rotation.x)),
            round3(THREE.MathUtils.radToDeg(obj.rotation.y)),
            round3(THREE.MathUtils.radToDeg(obj.rotation.z))
          ],
          scale: [round3(obj.scale.x), round3(obj.scale.y), round3(obj.scale.z)]
        });
      }
    });
  }

  private applyAxisConstraints(): void {
    const targetKind = this.currentTarget?.kind;
    if (targetKind === "light" && this.mode !== "translate") {
      this.controls.setMode("translate");
    } else if ((targetKind === "collider" || targetKind === "trigger") && this.mode === "rotate") {
      this.controls.setMode("translate");
    }
    const isCharRotate = targetKind === "character" && this.mode === "rotate";
    this.controls.showX = !isCharRotate;
    this.controls.showZ = !isCharRotate;
    this.controls.showY = true;
  }

  setMode(mode: GizmoMode): void {
    this.mode = mode;
    const targetKind = this.currentTarget?.kind;
    const effectiveMode =
      targetKind === "light"
        ? "translate"
        : (targetKind === "collider" || targetKind === "trigger") && mode === "rotate"
          ? "translate"
          : mode;
    this.controls.setMode(effectiveMode);
    this.applyAxisConstraints();
  }

  setSpace(space: GizmoSpace): void {
    this.space = space;
    this.controls.setSpace(space);
  }

  getSpace(): GizmoSpace {
    return this.space;
  }

  setSnap(snap: Partial<GizmoSnapConfig>): void {
    this.snap = { ...this.snap, ...snap };
    if (this.snap.enabled) {
      this.controls.setTranslationSnap(Math.max(0.01, this.snap.translation));
      this.controls.setRotationSnap(THREE.MathUtils.degToRad(Math.max(1, this.snap.rotationDeg)));
      this.controls.setScaleSnap(Math.max(0.01, this.snap.scale));
    } else {
      this.controls.setTranslationSnap(null);
      this.controls.setRotationSnap(null);
      this.controls.setScaleSnap(null);
    }
  }

  getSnap(): GizmoSnapConfig {
    return { ...this.snap };
  }

  setSize(size: number): void {
    const clamped = Math.min(1.5, Math.max(0.35, size));
    this.size = clamped;
    this.controls.setSize(clamped);
  }

  getSize(): number {
    return this.size;
  }

  attach(target: GizmoTarget, object: THREE.Object3D | null): void {
    if (!target || !object) {
      this.detach();
      return;
    }
    this.currentTarget = target;
    this.currentObject = object;
    this.controls.attach(object);
    this.controls.enabled = true;
    this.controls.getHelper().visible = true;
    this.applyAxisConstraints();
  }

  detach(): void {
    this.currentTarget = null;
    this.currentObject = null;
    this.dragging = false;
    this.orbitControls.enabled = true;
    this.controls.detach();
    this.controls.enabled = false;
    this.controls.getHelper().visible = false;
  }

  isDragging(): boolean {
    return this.dragging;
  }

  getTarget(): GizmoTarget {
    return this.currentTarget;
  }

  dispose(): void {
    this.detach();
    this.scene.remove(this.controls.getHelper());
    this.controls.dispose();
  }
}
