import * as THREE from "three";
import type { PhysicsWorldConfig, SpringPhysicsConfig } from "@vrmstage/project-schema";

export interface CharacterPhysicsBody {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  grounded: boolean;
  radius: number;
  height?: number;
}

/**
 * Extensible physics interface.
 * Phase 1 ships SimplePhysicsWorld (gravity, ground, stage bounds, box/sphere colliders, wind).
 * Phase 2 can swap in a Rapier3D backend implementing the exact same interface.
 */
export interface IPhysicsWorld {
  configure(config: PhysicsWorldConfig): void;
  getConfig(): PhysicsWorldConfig;
  sampleWind(timeSec: number, out?: THREE.Vector3): THREE.Vector3;
  stepCharacter(body: CharacterPhysicsBody, dt: number): void;
}

export class SimplePhysicsWorld implements IPhysicsWorld {
  private config: PhysicsWorldConfig = {
    gravity: -9.81,
    wind: [0.3, 0, 0.1],
    windTurbulence: 0.4,
    groundY: 0,
    stageRadius: 12,
    colliders: []
  };

  configure(config: PhysicsWorldConfig): void {
    this.config = {
      ...config,
      wind: [...config.wind],
      colliders: config.colliders ? config.colliders.map((c) => ({ ...c })) : []
    };
  }

  getConfig(): PhysicsWorldConfig {
    return this.config;
  }

  sampleWind(timeSec: number, out = new THREE.Vector3()): THREE.Vector3 {
    const [wx, wy, wz] = this.config.wind;
    const turb = this.config.windTurbulence;
    const gust = 1 + Math.sin(timeSec * 1.35) * 0.45 * turb + Math.cos(timeSec * 2.9) * 0.25 * turb;
    out.set(wx * gust, wy, wz * gust + Math.sin(timeSec * 0.9) * 0.2 * turb);
    return out;
  }

  stepCharacter(body: CharacterPhysicsBody, dt: number): void {
    // Gravity integration
    body.velocity.y += this.config.gravity * dt;
    body.position.addScaledVector(body.velocity, dt);

    // Ground plane
    if (body.position.y <= this.config.groundY) {
      body.position.y = this.config.groundY;
      body.velocity.y = 0;
      body.grounded = true;
    } else {
      body.grounded = false;
    }

    // Simple obstacle colliders (resolved before stage boundary clamp so rim colliders cannot push outside)
    const charHeight = body.height ?? 1.6;
    for (const col of this.config.colliders) {
      if (col.shape === "sphere") {
        // Match LightingAndEffects.syncColliderHelpers and editor label (size[0] is diameter)
        const sphereRadius = Math.max(0.2, (col.size[0] || 0) * 0.5);
        const colBottom = col.position[1] - sphereRadius;
        const colTop = col.position[1] + sphereRadius;
        if (body.position.y >= colTop || body.position.y + charHeight <= colBottom) {
          continue;
        }
        const dx = body.position.x - col.position[0];
        const dz = body.position.z - col.position[2];
        const minDist = sphereRadius + body.radius;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDist * minDist) {
          if (dSq > 0.00001) {
            const d = Math.sqrt(dSq);
            body.position.x = col.position[0] + (dx / d) * minDist;
            body.position.z = col.position[2] + (dz / d) * minDist;
          } else {
            body.position.z = col.position[2] + minDist;
          }
        }
      } else {
        const halfY = Math.max(0.1, col.size[1] || 0) * 0.5;
        const colBottom = col.position[1] - halfY;
        const colTop = col.position[1] + halfY;
        if (body.position.y >= colTop || body.position.y + charHeight <= colBottom) {
          continue;
        }
        const hx = Math.max(0.1, col.size[0] || 0) * 0.5 + body.radius;
        const hz = Math.max(0.1, col.size[2] || 0) * 0.5 + body.radius;
        const dx = body.position.x - col.position[0];
        const dz = body.position.z - col.position[2];
        if (Math.abs(dx) < hx && Math.abs(dz) < hz) {
          const penX = hx - Math.abs(dx);
          const penZ = hz - Math.abs(dz);
          if (penX < penZ) {
            body.position.x += dx >= 0 ? penX : -penX;
          } else {
            body.position.z += dz >= 0 ? penZ : -penZ;
          }
        }
      }
    }

    // Stage circular radius boundary
    const radialDistSq = body.position.x * body.position.x + body.position.z * body.position.z;
    const maxR = Math.max(1, this.config.stageRadius - body.radius);
    if (radialDistSq > maxR * maxR) {
      const dist = Math.sqrt(radialDistSq);
      body.position.x = (body.position.x / dist) * maxR;
      body.position.z = (body.position.z / dist) * maxR;
    }
  }
}

/**
 * Secondary spring-damper solver for bone-attached accessories (halos, tails, capes, wings, charms).
 * Reacts naturally to bone acceleration, gravity, and wind.
 */
export class AccessorySpringSolver {
  private prevWorldPos = new THREE.Vector3();
  private currentWorldPos = new THREE.Vector3();
  private initialized = false;
  private angleX = 0;
  private angleZ = 0;
  private velX = 0;
  private velZ = 0;

  reset(): void {
    this.initialized = false;
    this.angleX = 0;
    this.angleZ = 0;
    this.velX = 0;
    this.velZ = 0;
  }

  step(
    targetPivot: THREE.Object3D,
    baseRotationRad: THREE.Euler,
    config: SpringPhysicsConfig,
    wind: THREE.Vector3,
    dt: number
  ): void {
    if (!config.enabled || dt <= 0) {
      targetPivot.rotation.copy(baseRotationRad);
      return;
    }

    const clampedDt = Math.min(dt, 0.05);
    targetPivot.getWorldPosition(this.currentWorldPos);

    let accelX = 0;
    let accelZ = 0;
    if (this.initialized) {
      const dx = (this.currentWorldPos.x - this.prevWorldPos.x) / clampedDt;
      const dz = (this.currentWorldPos.z - this.prevWorldPos.z) / clampedDt;
      accelX = THREE.MathUtils.clamp(-dz * 1.4, -18, 18);
      accelZ = THREE.MathUtils.clamp(dx * 1.4, -18, 18);
    } else {
      this.initialized = true;
    }
    this.prevWorldPos.copy(this.currentWorldPos);

    // Wind & subtle gravity torque
    const windTorqueX = wind.z * config.windScale * 2.2;
    const windTorqueZ = -wind.x * config.windScale * 2.2;
    const gravityPullX = config.gravityScale * 0.25;

    const k = Math.max(1, config.stiffness);
    const c = Math.max(0.2, config.damping);

    const forceX = -k * this.angleX - c * this.velX + accelX + windTorqueX + gravityPullX;
    const forceZ = -k * this.angleZ - c * this.velZ + accelZ + windTorqueZ;

    this.velX += forceX * clampedDt;
    this.velZ += forceZ * clampedDt;
    this.angleX += this.velX * clampedDt;
    this.angleZ += this.velZ * clampedDt;

    const maxRad = THREE.MathUtils.degToRad(Math.max(2, config.maxAngleDeg));
    this.angleX = THREE.MathUtils.clamp(this.angleX, -maxRad, maxRad);
    this.angleZ = THREE.MathUtils.clamp(this.angleZ, -maxRad, maxRad);

    targetPivot.rotation.set(
      baseRotationRad.x + this.angleX,
      baseRotationRad.y,
      baseRotationRad.z + this.angleZ
    );
  }
}
