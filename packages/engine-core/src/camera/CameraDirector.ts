import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { CameraEasing, CameraShot, Vec3 } from "@vrmstage/project-schema";
import type { LoadedCharacterRuntime } from "../vrm/VrmCharacterManager.js";

export type CameraAxisView = "front" | "back" | "left" | "right" | "top" | "iso";

interface ActiveTransition {
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
  fromFov: number;
  toFov: number;
  elapsed: number;
  duration: number;
  easing: CameraEasing;
}

/**
 * Controls the 3D camera:
 * - OrbitControls in Editor mode (so users can orbit/pan/zoom freely and click "Capture View").
 * - Automatic VRM-aware framing presets (closeup, medium, wide, over_shoulder, custom).
 * - Smooth eased transitions + camera shake + 3rd-person follow mode.
 */
export class CameraDirector {
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private transition: ActiveTransition | null = null;
  private shakeTime = 0;
  private shakeIntensity = 0;
  private navigationSpeed = 1;

  constructor(domElement: HTMLElement, aspect = 16 / 9) {
    this.camera = new THREE.PerspectiveCamera(38, aspect, 0.05, 200);
    this.camera.position.set(0, 1.48, 2.85);

    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.set(0, 1.25, 0);
    this.controls.minDistance = 0.55;
    this.controls.maxDistance = 18;
    this.controls.maxPolarAngle = Math.PI * 0.54;
    this.controls.update();
  }

  setFov(fov: number): void {
    const clamped = Math.min(90, Math.max(20, fov));
    this.camera.fov = clamped;
    this.camera.updateProjectionMatrix();
  }

  getFov(): number {
    return this.camera.fov;
  }

  setNavigationSpeed(speed: number): void {
    const clamped = Math.min(3, Math.max(0.25, speed));
    this.navigationSpeed = clamped;
    this.controls.rotateSpeed = clamped;
    this.controls.panSpeed = clamped;
    this.controls.zoomSpeed = clamped;
  }

  getNavigationSpeed(): number {
    return this.navigationSpeed;
  }

  focusOnPoint(point: THREE.Vector3, distance = 2.4, durationSec = 0.45): void {
    const dir = this.camera.position.clone().sub(this.controls.target);
    if (dir.length() < 0.01) {
      dir.set(0, 0.35, 1);
    }
    dir.normalize();
    const clampedDist = Math.min(12, Math.max(0.7, distance));
    const destination = point.clone().addScaledVector(dir, clampedDist);
    this.transitionTo(
      {
        preset: "custom",
        position: [destination.x, destination.y, destination.z],
        target: [point.x, point.y, point.z],
        fov: this.camera.fov
      },
      undefined,
      durationSec,
      "easeInOut"
    );
  }

  snapToAxisView(view: CameraAxisView, durationSec = 0.35): void {
    const target = this.controls.target.clone();
    const dist = Math.min(12, Math.max(1.2, this.camera.position.distanceTo(target)));
    const dir = new THREE.Vector3();
    switch (view) {
      case "front":
        dir.set(0, 0.14, 1);
        break;
      case "back":
        dir.set(0, 0.14, -1);
        break;
      case "right":
        dir.set(1, 0.14, 0);
        break;
      case "left":
        dir.set(-1, 0.14, 0);
        break;
      case "top":
        dir.set(0, 0.995, 0.1);
        break;
      case "iso":
        dir.set(0.65, 0.45, 0.65);
        break;
    }
    dir.normalize();
    const destination = target.clone().addScaledVector(dir, dist);
    this.transitionTo(
      {
        preset: "custom",
        position: [destination.x, destination.y, destination.z],
        target: [target.x, target.y, target.z],
        fov: this.camera.fov
      },
      undefined,
      durationSec,
      "easeInOut"
    );
  }

  resolveShot(
    shot: CameraShot,
    character?: LoadedCharacterRuntime
  ): { position: THREE.Vector3; target: THREE.Vector3; fov: number } {
    const fov = shot.fov ?? 38;
    if (shot.preset === "custom" && shot.position && shot.target) {
      return {
        position: new THREE.Vector3(...shot.position),
        target: new THREE.Vector3(...shot.target),
        fov
      };
    }

    const headPos = character ? character.getHeadWorldPosition() : new THREE.Vector3(0, 1.48, 0);
    const charPos = character ? character.container.position : new THREE.Vector3(0, 0, 0);
    const forward = new THREE.Vector3(0, 0, 1);
    if (character) {
      forward.applyAxisAngle(new THREE.Vector3(0, 1, 0), character.container.rotation.y);
    }
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), forward).normalize();

    switch (shot.preset) {
      case "closeup":
        return {
          target: headPos.clone().add(new THREE.Vector3(0, -0.02, 0)),
          position: headPos.clone().addScaledVector(forward, 1.05).addScaledVector(right, 0.08),
          fov: 32
        };
      case "wide":
        return {
          target: new THREE.Vector3(charPos.x, charPos.y + 0.95, charPos.z),
          position: new THREE.Vector3(charPos.x, charPos.y + 1.45, charPos.z)
            .addScaledVector(forward, 4.1)
            .addScaledVector(right, 0.35),
          fov: 42
        };
      case "over_shoulder":
        return {
          target: headPos.clone().addScaledVector(forward, 1.2),
          position: headPos
            .clone()
            .addScaledVector(forward, -1.25)
            .addScaledVector(right, 0.52)
            .add(new THREE.Vector3(0, 0.12, 0)),
          fov: 40
        };
      case "medium":
      default:
        return {
          target: new THREE.Vector3(headPos.x, headPos.y - 0.24, headPos.z),
          position: new THREE.Vector3(headPos.x, headPos.y - 0.08, headPos.z)
            .addScaledVector(forward, 2.35)
            .addScaledVector(right, 0.14),
          fov: 36
        };
    }
  }

  transitionTo(
    shot: CameraShot,
    character?: LoadedCharacterRuntime,
    durationSec = 0.9,
    easing: CameraEasing = "easeInOut"
  ): void {
    const resolved = this.resolveShot(shot, character);
    if (durationSec <= 0.02 || easing === "cut") {
      this.transition = null;
      this.camera.position.copy(resolved.position);
      this.controls.target.copy(resolved.target);
      this.camera.fov = resolved.fov;
      this.camera.updateProjectionMatrix();
      this.controls.update();
      return;
    }

    this.transition = {
      fromPos: this.camera.position.clone(),
      toPos: resolved.position,
      fromTarget: this.controls.target.clone(),
      toTarget: resolved.target,
      fromFov: this.camera.fov,
      toFov: resolved.fov,
      elapsed: 0,
      duration: durationSec,
      easing
    };
  }

  triggerShake(intensity: number, durationSec = 0.45): void {
    this.shakeIntensity = Math.max(0, intensity);
    this.shakeTime = Math.max(0, durationSec);
  }

  captureCurrentShot(): CameraShot {
    const round3 = (n: number) => Math.round(n * 1000) / 1000;
    const pos: Vec3 = [
      round3(this.camera.position.x),
      round3(this.camera.position.y),
      round3(this.camera.position.z)
    ];
    const target: Vec3 = [
      round3(this.controls.target.x),
      round3(this.controls.target.y),
      round3(this.controls.target.z)
    ];
    return {
      preset: "custom",
      position: pos,
      target,
      fov: Math.round(this.camera.fov)
    };
  }

  followThirdPerson(character: LoadedCharacterRuntime | undefined, dt: number): void {
    if (!character || character.config.controllerMode !== "third_person") return;
    this.transition = null;
    const desiredTarget = character.container.position.clone().add(new THREE.Vector3(0, 1.32, 0));
    const offset = this.camera.position.clone().sub(this.controls.target);
    if (offset.length() < 1.8 || offset.length() > 6.5) {
      offset.set(0, 0.8, 3.2);
    }
    const alpha = 1 - Math.exp(-dt * 8);
    this.controls.target.lerp(desiredTarget, alpha);
    this.camera.position.lerp(desiredTarget.clone().add(offset), alpha);
  }

  update(dt: number): void {
    if (this.transition) {
      this.transition.elapsed += dt;
      const rawT = Math.min(1, this.transition.elapsed / this.transition.duration);
      const t =
        this.transition.easing === "easeInOut"
          ? rawT < 0.5
            ? 2 * rawT * rawT
            : 1 - Math.pow(-2 * rawT + 2, 2) / 2
          : rawT;

      this.camera.position.lerpVectors(this.transition.fromPos, this.transition.toPos, t);
      this.controls.target.lerpVectors(this.transition.fromTarget, this.transition.toTarget, t);
      this.camera.fov = THREE.MathUtils.lerp(this.transition.fromFov, this.transition.toFov, t);
      this.camera.updateProjectionMatrix();

      if (rawT >= 1) {
        this.transition = null;
      }
    }

    this.controls.update();

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const decay = this.shakeTime > 0 ? this.shakeIntensity * (this.shakeTime / 0.45) : 0;
      this.camera.position.x += (Math.random() - 0.5) * decay * 0.28;
      this.camera.position.y += (Math.random() - 0.5) * decay * 0.28;
    }
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.controls.dispose();
  }
}
