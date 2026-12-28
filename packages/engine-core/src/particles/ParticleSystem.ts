import * as THREE from "three";
import type { ParticleEmitterConfig, SceneParticlePreset } from "@vrmstage/project-schema";

interface ParticleState {
  age: number;
  life: number;
  vx: number;
  vy: number;
  vz: number;
}

function createSoftCircleTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.45, "rgba(255,255,255,0.75)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

let sharedParticleTex: THREE.CanvasTexture | null | undefined;
function getParticleTexture(): THREE.CanvasTexture | null {
  if (sharedParticleTex === undefined) {
    sharedParticleTex = createSoftCircleTexture();
  }
  return sharedParticleTex;
}

/**
 * Reusable GPU Points particle emitter.
 * Can be mounted globally in the scene OR attached directly to any VRM character bone.
 */
export class ParticleEmitterInstance {
  readonly object: THREE.Points;
  private geometry: THREE.BufferGeometry;
  private material: THREE.PointsMaterial;
  private positions: Float32Array;
  private colors: Float32Array;
  private states: ParticleState[] = [];
  private config: ParticleEmitterConfig;
  private isGlobalVolume: boolean;

  constructor(config: ParticleEmitterConfig, isGlobalVolume = false) {
    this.config = { ...config };
    this.isGlobalVolume = isGlobalVolume;

    const count = Math.max(4, Math.min(800, Math.floor(config.count || 40)));
    this.positions = new Float32Array(count * 3);
    this.colors = new Float32Array(count * 3);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute("color", new THREE.BufferAttribute(this.colors, 3));

    const tex = getParticleTexture();
    this.material = new THREE.PointsMaterial({
      size: config.size || 0.08,
      map: tex ?? undefined,
      vertexColors: true,
      transparent: true,
      opacity: config.opacity ?? 0.85,
      depthWrite: false,
      blending:
        config.preset === "rain" || config.preset === "snow" || config.preset === "sakura"
          ? THREE.NormalBlending
          : THREE.AdditiveBlending,
      sizeAttenuation: true
    });

    this.object = new THREE.Points(this.geometry, this.material);
    this.object.frustumCulled = false;

    for (let i = 0; i < count; i++) {
      const state: ParticleState = { age: 0, life: 1, vx: 0, vy: 0, vz: 0 };
      this.states.push(state);
      this.respawn(i, true);
    }
  }

  private respawn(index: number, randomizeAge: boolean): void {
    const c = this.config;
    const state = this.states[index];
    const i3 = index * 3;

    const c1 = new THREE.Color(c.color || "#38bdf8");
    const c2 = new THREE.Color(c.secondaryColor || c.color || "#f472b6");
    const mixed = c1.clone().lerp(c2, Math.random());
    this.colors[i3] = mixed.r;
    this.colors[i3 + 1] = mixed.g;
    this.colors[i3 + 2] = mixed.b;

    const spread = Math.max(0.05, c.spread || 0.35);
    const speed = Math.max(0.05, c.speed || 0.7);

    if (this.isGlobalVolume) {
      this.positions[i3] = (Math.random() - 0.5) * spread * 2;
      this.positions[i3 + 1] = randomizeAge ? Math.random() * 5.2 : 4.2 + Math.random() * 1.4;
      this.positions[i3 + 2] = (Math.random() - 0.5) * spread * 2;
      state.vx = (Math.random() - 0.5) * speed * 0.4;
      state.vy = c.preset === "aura" ? (Math.random() - 0.3) * speed * 0.35 : -speed * (0.7 + Math.random() * 0.6);
      state.vz = (Math.random() - 0.5) * speed * 0.4;
      state.life = 3.5 + Math.random() * 3.0;
    } else {
      const theta = Math.random() * Math.PI * 2;
      const r = Math.random() * spread;
      this.positions[i3] = Math.cos(theta) * r;
      this.positions[i3 + 1] = (Math.random() - 0.5) * spread * 0.6;
      this.positions[i3 + 2] = Math.sin(theta) * r;

      if (c.preset === "fire") {
        state.vx = (Math.random() - 0.5) * speed * 0.35;
        state.vy = speed * (0.8 + Math.random() * 0.7);
        state.vz = (Math.random() - 0.5) * speed * 0.35;
      } else if (c.preset === "aura") {
        state.vx = Math.cos(theta) * speed * 0.45;
        state.vy = speed * (0.4 + Math.random() * 0.6);
        state.vz = Math.sin(theta) * speed * 0.45;
      } else {
        state.vx = (Math.random() - 0.5) * speed;
        state.vy = (Math.random() - 0.2) * speed;
        state.vz = (Math.random() - 0.5) * speed;
      }
      state.life = 0.7 + Math.random() * 1.1;
    }

    state.age = randomizeAge ? Math.random() * state.life : 0;
  }

  update(dt: number, wind: THREE.Vector3): void {
    const grav = this.config.gravity ?? 0;
    const count = this.states.length;

    for (let i = 0; i < count; i++) {
      const s = this.states[i];
      s.age += dt;
      const i3 = i * 3;

      if (s.age >= s.life || (this.isGlobalVolume && this.positions[i3 + 1] < -0.15)) {
        this.respawn(i, false);
        continue;
      }

      s.vy += grav * dt;
      const windInfluence = this.isGlobalVolume ? 0.55 : 0.2;
      this.positions[i3] += (s.vx + wind.x * windInfluence) * dt;
      this.positions[i3 + 1] += (s.vy + wind.y * windInfluence) * dt;
      this.positions[i3 + 2] += (s.vz + wind.z * windInfluence) * dt;

      if (this.config.preset === "sakura") {
        this.positions[i3] += Math.sin(s.age * 2.5 + i) * 0.25 * dt;
      }
    }

    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

export function getSceneParticleConfig(preset: SceneParticlePreset): ParticleEmitterConfig | null {
  switch (preset) {
    case "sakura":
      return {
        preset: "sakura",
        color: "#fbcfe8",
        secondaryColor: "#f472b6",
        count: 140,
        size: 0.11,
        speed: 0.65,
        spread: 6.5,
        gravity: -0.05,
        opacity: 0.9
      };
    case "dust":
      return {
        preset: "aura",
        color: "#bae6fd",
        secondaryColor: "#fde68a",
        count: 110,
        size: 0.075,
        speed: 0.25,
        spread: 5.5,
        gravity: 0.02,
        opacity: 0.72
      };
    case "rain":
      return {
        preset: "rain",
        color: "#93c5fd",
        secondaryColor: "#e0f2fe",
        count: 320,
        size: 0.06,
        speed: 5.4,
        spread: 7.5,
        gravity: -1.2,
        opacity: 0.65
      };
    case "snow":
      return {
        preset: "snow",
        color: "#ffffff",
        secondaryColor: "#dbeafe",
        count: 200,
        size: 0.095,
        speed: 0.85,
        spread: 7.0,
        gravity: -0.03,
        opacity: 0.9
      };
    case "none":
    default:
      return null;
  }
}
