import * as THREE from "three";
import type { IPhysicsWorld, CharacterPhysicsBody } from "../physics/PhysicsWorld.js";
import type { LoadedCharacterRuntime } from "../vrm/VrmCharacterManager.js";

/**
 * Dual character controller:
 * - In "vn_stage" mode, character stays at staged coordinates and animations are driven by editor/dialogue/cinematics.
 * - In "third_person" mode, responds to WASD/Arrow keys + Shift (run) + Space (jump),
 *   integrating with PhysicsWorld gravity & colliders and switching idle/walk/run animations smoothly.
 */
export class CharacterController {
  private keys = new Set<string>();
  private bodies = new Map<string, CharacterPhysicsBody>();
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private attached = false;

  constructor() {
    this.boundKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) {
        return;
      }
      this.keys.add(e.code);
    };
    this.boundKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };
  }

  attachInput(): void {
    if (this.attached || typeof window === "undefined") return;
    window.addEventListener("keydown", this.boundKeyDown);
    window.addEventListener("keyup", this.boundKeyUp);
    this.attached = true;
  }

  detachInput(): void {
    if (!this.attached || typeof window === "undefined") return;
    window.removeEventListener("keydown", this.boundKeyDown);
    window.removeEventListener("keyup", this.boundKeyUp);
    this.keys.clear();
    this.attached = false;
  }

  update(
    character: LoadedCharacterRuntime | undefined,
    camera: THREE.Camera,
    physics: IPhysicsWorld,
    dt: number
  ): void {
    if (!character || character.config.controllerMode !== "third_person") {
      return;
    }

    let body = this.bodies.get(character.id);
    if (!body) {
      body = {
        position: character.container.position.clone(),
        velocity: new THREE.Vector3(),
        grounded: true,
        radius: 0.35
      };
      this.bodies.set(character.id, body);
    }

    const forwardInput =
      (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0) -
      (this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0);
    const rightInput =
      (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0) -
      (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0);
    const isRunning = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
    const wantsJump = this.keys.has("Space");

    // Camera-relative horizontal basis
    const camForward = new THREE.Vector3();
    camera.getWorldDirection(camForward);
    camForward.y = 0;
    if (camForward.lengthSq() < 0.0001) camForward.set(0, 0, -1);
    camForward.normalize();

    const camRight = new THREE.Vector3().crossVectors(camForward, new THREE.Vector3(0, 1, 0)).normalize();
    const moveDir = new THREE.Vector3()
      .addScaledVector(camForward, forwardInput)
      .addScaledVector(camRight, rightInput);

    const speed = isRunning ? 4.6 : 2.3;
    if (moveDir.lengthSq() > 0.001) {
      moveDir.normalize();
      body.velocity.x = moveDir.x * speed;
      body.velocity.z = moveDir.z * speed;

      const targetYaw = Math.atan2(moveDir.x, moveDir.z);
      const currentYaw = character.container.rotation.y;
      let diff = targetYaw - currentYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      character.container.rotation.y += diff * (1 - Math.exp(-dt * 12));

      character.config.animation = isRunning ? "run" : "walk";
    } else {
      body.velocity.x *= Math.exp(-dt * 14);
      body.velocity.z *= Math.exp(-dt * 14);
      if (character.config.animation === "walk" || character.config.animation === "run") {
        character.config.animation = "idle";
      }
    }

    if (wantsJump && body.grounded) {
      body.velocity.y = 4.9;
      body.grounded = false;
    }

    physics.stepCharacter(body, dt);
    character.container.position.copy(body.position);
  }
}
