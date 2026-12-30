import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import type {
  AssetEntry,
  LightingConfig,
  PostFxConfig,
  SceneCollider,
  SceneParticlePreset,
  SceneTrigger,
  StagePresetId
} from "@vrmstage/project-schema";
import {
  getSceneParticleConfig,
  ParticleEmitterInstance
} from "../particles/ParticleSystem.js";
import type { EnvironmentStats } from "../EventBus.js";

const SKY_VERTEX = `
varying vec3 vWorldDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SKY_FRAGMENT = `
uniform vec3 uTopColor;
uniform vec3 uBottomColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uTime;
varying vec3 vWorldDir;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec3 dir = normalize(vWorldDir);
  float h = dir.y;
  float t = smoothstep(-0.08, 0.72, h);
  vec3 col = mix(uBottomColor, uTopColor, t);

  // Soft horizon atmospheric glow band
  float horizonBand = exp(-abs(h - 0.02) * 10.0) * 0.28;
  col += mix(uBottomColor, uSunColor, 0.45) * horizonBand;

  // Soft directional sun / moon halo
  float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
  col += uSunColor * pow(sunDot, 22.0) * 0.42;
  col += uSunColor * smoothstep(0.996, 0.9995, sunDot) * 0.85;

  // Faint twilight / night stars when top sky luminance is low
  float lum = dot(uTopColor, vec3(0.299, 0.587, 0.114));
  float starMask = smoothstep(0.32, 0.06, lum) * smoothstep(0.08, 0.35, h);
  if (starMask > 0.01) {
    vec2 gridUv = dir.xz / (h + 0.35) * 42.0;
    vec2 id = floor(gridUv);
    vec2 f = fract(gridUv) - 0.5;
    float rnd = hash21(id);
    if (rnd > 0.94) {
      float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + rnd * 100.0);
      float d = length(f);
      float star = smoothstep(0.11, 0.0, d) * twinkle;
      col += vec3(0.85, 0.92, 1.0) * star * starMask * 1.15;
    }
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

function createStylizedFloorTexture(variant: "cyber" | "shrine" | "studio"): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  if (variant === "cyber") {
    ctx.fillStyle = "#182132";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.16)";
    ctx.lineWidth = 2;
    const step = 64;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(148, 163, 184, 0.05)";
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        if (((x / step) + (y / step)) % 2 === 0) {
          ctx.fillRect(x + 4, y + 4, step - 8, step - 8);
        }
      }
    }
  } else if (variant === "shrine") {
    ctx.fillStyle = "#2b292e";
    ctx.fillRect(0, 0, size, size);
    const step = 85;
    for (let y = 0; y < size; y += step) {
      const offset = ((y / step) % 2) * 42;
      for (let x = -42; x < size + 42; x += step) {
        const shade = 38 + ((x * 7 + y * 13) & 15);
        ctx.fillStyle = `rgb(${shade + 6}, ${shade + 2}, ${shade + 8})`;
        ctx.fillRect(x + offset + 3, y + 3, step - 6, step - 6);
      }
    }
  } else {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size * 0.7);
    grad.addColorStop(0, "#475569");
    grad.addColorStop(1, "#1e293b");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Manages 3-point anime/studio lighting (Key + Hemisphere Fill + Rim),
 * dynamic point/spot lights, procedural atmospheric sky dome, 4 stylized 3D stage presets,
 * auto-optimized GLB environment loading, GPU post-processing (Bloom), and scene particles.
 */
export class LightingAndEffects {
  private scene: THREE.Scene;
  private renderer: THREE.WebGLRenderer;
  private camera: THREE.PerspectiveCamera;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private skyMat: THREE.ShaderMaterial;
  private skyMesh: THREE.Mesh;
  private stageGroup: THREE.Group;
  private activeStagePreset: StagePresetId | null = null;
  private primaryFloorMat: THREE.MeshStandardMaterial | null = null;
  private floorTexture: THREE.CanvasTexture | null = null;
  private dynamicLightGroup: THREE.Group;
  private lightAnchors = new Map<string, THREE.Group>();
  private envGroup: THREE.Group;
  private colliderHelperGroup: THREE.Group;
  private colliderMeshes = new Map<string, THREE.Mesh>();
  private triggerHelperGroup: THREE.Group;
  private triggerMeshes = new Map<string, THREE.Group>();
  private showLightHelpers = false;
  private editorGrid: THREE.GridHelper;
  private loadedEnvAssetId: string | undefined;
  private loadedEnvAutoOpt = true;
  private gltfLoader = new GLTFLoader();
  private isNight = false;

  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private bloomEnabled = true;

  private activeParticlePreset: SceneParticlePreset = "none";
  private sceneParticles: ParticleEmitterInstance | null = null;
  private onError?: (msg: string) => void;
  private onEnvironmentStats?: (stats: EnvironmentStats) => void;

  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    camera: THREE.PerspectiveCamera,
    onError?: (msg: string) => void,
    onEnvironmentStats?: (stats: EnvironmentStats) => void
  ) {
    this.scene = scene;
    this.renderer = renderer;
    this.camera = camera;
    this.onError = onError;
    this.onEnvironmentStats = onEnvironmentStats;

    // 3-Point Studio/Anime Lighting
    this.keyLight = new THREE.DirectionalLight("#fff4e0", 2.2);
    this.keyLight.position.set(5, 8, 5);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 32;
    const d = 8;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.HemisphereLight("#b9d9ff", "#334155", 0.9);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight("#fb7185", 1.8);
    this.rimLight.position.set(-4, 4.2, -5.5);
    this.scene.add(this.rimLight);

    // Upgraded Sky Dome with Horizon Glow, Sun/Moon Halo & Twilight Stars
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color("#312e81") },
        uBottomColor: { value: new THREE.Color("#fb923c") },
        uSunDir: { value: new THREE.Vector3(0.6, 0.35, 0.7).normalize() },
        uSunColor: { value: new THREE.Color("#ffedd5") },
        uTime: { value: 0 }
      }
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(85, 32, 20), this.skyMat);
    this.scene.add(this.skyMesh);

    // Stylized 3D Stage Container
    this.stageGroup = new THREE.Group();
    this.scene.add(this.stageGroup);
    this.setStagePreset("cyber_plaza");

    // Dynamic lights, collider wireframes & external environment containers
    this.dynamicLightGroup = new THREE.Group();
    this.scene.add(this.dynamicLightGroup);
    this.colliderHelperGroup = new THREE.Group();
    this.scene.add(this.colliderHelperGroup);
    this.triggerHelperGroup = new THREE.Group();
    this.scene.add(this.triggerHelperGroup);
    this.editorGrid = new THREE.GridHelper(24, 24, "#38bdf8", "#334155");
    this.editorGrid.position.y = 0.006;
    const gridMaterials = Array.isArray(this.editorGrid.material)
      ? this.editorGrid.material
      : [this.editorGrid.material];
    for (const mat of gridMaterials) {
      mat.transparent = true;
      mat.opacity = 0.38;
    }
    this.editorGrid.visible = false;
    this.scene.add(this.editorGrid);
    this.envGroup = new THREE.Group();
    this.scene.add(this.envGroup);

    // Post-processing composer
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.24, 0.45, 0.92);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  isNightLighting(): boolean {
    return this.isNight;
  }

  private clearGroup(group: THREE.Group): void {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      child.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry?.dispose();
          const mat = mesh.material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat?.dispose();
        }
      });
    }
  }

  setStagePreset(preset: StagePresetId = "cyber_plaza"): void {
    if (this.activeStagePreset === preset) return;
    this.activeStagePreset = preset;

    this.clearGroup(this.stageGroup);
    this.floorTexture?.dispose();
    this.floorTexture = null;
    this.primaryFloorMat = null;

    if (preset === "minimal_grid") {
      const floorMat = new THREE.MeshStandardMaterial({
        color: "#1e293b",
        roughness: 0.65,
        metalness: 0.15
      });
      this.primaryFloorMat = floorMat;
      const disk = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 0.12, 48), floorMat);
      disk.position.y = -0.06;
      disk.receiveShadow = true;
      this.stageGroup.add(disk);

      const grid = new THREE.GridHelper(24, 24, "#64748b", "#334155");
      grid.position.y = 0.002;
      (grid.material as THREE.Material).transparent = true;
      (grid.material as THREE.Material).opacity = 0.28;
      this.stageGroup.add(grid);
      return;
    }

    if (preset === "studio_cyclorama") {
      this.floorTexture = createStylizedFloorTexture("studio");
      const floorMat = new THREE.MeshStandardMaterial({
        color: "#475569",
        map: this.floorTexture ?? undefined,
        roughness: 0.42,
        metalness: 0.08
      });
      this.primaryFloorMat = floorMat;

      const disk = new THREE.Mesh(new THREE.CylinderGeometry(15, 15, 0.12, 64), floorMat);
      disk.position.y = -0.06;
      disk.receiveShadow = true;
      this.stageGroup.add(disk);

      // Curved backdrop cyclorama wall behind characters
      const wall = new THREE.Mesh(
        new THREE.CylinderGeometry(7.5, 7.5, 6.5, 48, 1, true, Math.PI * 0.62, Math.PI * 0.76),
        new THREE.MeshStandardMaterial({
          color: "#334155",
          roughness: 0.8,
          metalness: 0.05,
          side: THREE.BackSide
        })
      );
      wall.position.y = 3.2;
      wall.receiveShadow = true;
      this.stageGroup.add(wall);

      // Soft side reflector strips
      const stripMat = new THREE.MeshBasicMaterial({ color: "#cbd5e1", transparent: true, opacity: 0.42 });
      for (const side of [-1, 1]) {
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 3.2), stripMat.clone());
        panel.position.set(side * 4.2, 1.8, -1.6);
        panel.lookAt(0, 1.2, 0);
        this.stageGroup.add(panel);
      }
      return;
    }

    if (preset === "shrine_garden") {
      this.floorTexture = createStylizedFloorTexture("shrine");
      const groundMat = new THREE.MeshStandardMaterial({
        color: "#3f3842",
        map: this.floorTexture ?? undefined,
        roughness: 0.82,
        metalness: 0.08
      });
      this.primaryFloorMat = groundMat;

      const ground = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 0.14, 48), groundMat);
      ground.position.y = -0.07;
      ground.receiveShadow = true;
      this.stageGroup.add(ground);

      // Stone stepping walkway toward Torii gate
      const stoneMat = new THREE.MeshStandardMaterial({ color: "#64748b", roughness: 0.85 });
      for (let i = 0; i < 6; i++) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.52), stoneMat.clone());
        slab.position.set(0, 0.015, -0.6 - i * 0.78);
        slab.receiveShadow = true;
        this.stageGroup.add(slab);
      }

      // Stylized Torii gate archway at z = -5.0
      const redMat = new THREE.MeshStandardMaterial({ color: "#b91c1c", roughness: 0.45, metalness: 0.1 });
      const darkWoodMat = new THREE.MeshStandardMaterial({ color: "#1e1b24", roughness: 0.65 });
      const pillarGeo = new THREE.CylinderGeometry(0.16, 0.2, 3.6, 14);
      for (const side of [-1, 1]) {
        const pillar = new THREE.Mesh(pillarGeo.clone(), redMat.clone());
        pillar.position.set(side * 1.9, 1.8, -5.0);
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        this.stageGroup.add(pillar);

        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.35, 14), darkWoodMat.clone());
        base.position.set(side * 1.9, 0.175, -5.0);
        base.receiveShadow = true;
        this.stageGroup.add(base);
      }
      const kasagi = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.24, 0.42), redMat.clone());
      kasagi.position.set(0, 3.65, -5.0);
      kasagi.castShadow = true;
      this.stageGroup.add(kasagi);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 0.48), darkWoodMat.clone());
      cap.position.set(0, 3.82, -5.0);
      this.stageGroup.add(cap);
      const nuki = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 0.24), redMat.clone());
      nuki.position.set(0, 2.95, -5.0);
      nuki.castShadow = true;
      this.stageGroup.add(nuki);

      // 4 Traditional stone lantern posts
      const glowMat = new THREE.MeshBasicMaterial({ color: "#fcd34d" });
      for (const [lx, lz] of [
        [-2.7, -1.8],
        [2.7, -1.8],
        [-3.4, -4.1],
        [3.4, -4.1]
      ]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 1.1, 8), stoneMat.clone());
        post.position.set(lx, 0.55, lz);
        post.castShadow = true;
        this.stageGroup.add(post);
        const core = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.22), glowMat.clone());
        core.position.set(lx, 1.2, lz);
        this.stageGroup.add(core);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 6), stoneMat.clone());
        roof.position.set(lx, 1.43, lz);
        roof.castShadow = true;
        this.stageGroup.add(roof);
      }

      // Stylized blossom perimeter trees
      const trunkMat = new THREE.MeshStandardMaterial({ color: "#3b2f2f", roughness: 0.9 });
      const blossomMat = new THREE.MeshStandardMaterial({
        color: "#f9a8d4",
        emissive: "#831843",
        emissiveIntensity: 0.18,
        roughness: 0.7
      });
      for (const [tx, tz, sc] of [
        [-5.2, -3.5, 1.1],
        [5.0, -3.8, 1.25],
        [-4.6, -6.2, 0.95],
        [4.8, -6.4, 1.0]
      ]) {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * sc, 0.22 * sc, 2.4 * sc, 10), trunkMat.clone());
        trunk.position.set(tx, 1.2 * sc, tz);
        trunk.castShadow = true;
        this.stageGroup.add(trunk);
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15 * sc, 1), blossomMat.clone());
        crown.position.set(tx, 2.65 * sc, tz);
        crown.castShadow = true;
        this.stageGroup.add(crown);
      }
      return;
    }

    // Default: "cyber_plaza" — multi-tiered anime plaza dais with perimeter lantern pillars
    this.floorTexture = createStylizedFloorTexture("cyber");
    const outerMat = new THREE.MeshStandardMaterial({
      color: "#1f293d",
      map: this.floorTexture ?? undefined,
      roughness: 0.58,
      metalness: 0.22
    });
    this.primaryFloorMat = outerMat;

    const outerFloor = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 0.16, 64), outerMat);
    outerFloor.position.y = -0.08;
    outerFloor.receiveShadow = true;
    this.stageGroup.add(outerFloor);

    // Subtle elevated central dais (flush at y = 0 so character feet rest cleanly)
    const daisMat = new THREE.MeshStandardMaterial({
      color: "#1e293b",
      roughness: 0.42,
      metalness: 0.35
    });
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.45, 0.08, 32), daisMat);
    dais.position.y = -0.04;
    dais.receiveShadow = true;
    this.stageGroup.add(dais);

    // Crisp rim accent rings
    const ringCyan = new THREE.Mesh(
      new THREE.RingGeometry(4.06, 4.18, 64),
      new THREE.MeshBasicMaterial({
        color: "#38bdf8",
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55
      })
    );
    ringCyan.rotation.x = -Math.PI / 2;
    ringCyan.position.y = 0.004;
    this.stageGroup.add(ringCyan);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(1.75, 1.82, 48),
      new THREE.MeshBasicMaterial({
        color: "#818cf8",
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.35
      })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.005;
    this.stageGroup.add(innerRing);

    // 6 architectural perimeter pillars with glowing strips
    const pillarMat = new THREE.MeshStandardMaterial({
      color: "#0f172a",
      roughness: 0.4,
      metalness: 0.55
    });
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const px = Math.cos(angle) * 5.2;
      const pz = Math.sin(angle) * 5.2;
      const isWarm = i % 2 === 0;
      const accentHex = isWarm ? "#38bdf8" : "#c084fc";

      const column = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.1, 0.28), pillarMat.clone());
      column.position.set(px, 1.55, pz);
      column.lookAt(0, 1.55, 0);
      column.castShadow = true;
      column.receiveShadow = true;
      this.stageGroup.add(column);

      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 2.2, 0.3),
        new THREE.MeshBasicMaterial({ color: accentHex })
      );
      strip.position.set(px, 1.65, pz);
      strip.lookAt(0, 1.65, 0);
      this.stageGroup.add(strip);

      const cap = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        new THREE.MeshBasicMaterial({ color: accentHex })
      );
      cap.position.set(px, 3.35, pz);
      this.stageGroup.add(cap);
    }

    // Subtle floating outer light bollards
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const bx = Math.cos(angle) * 3.85;
      const bz = Math.sin(angle) * 3.85;
      const bollard = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.05, 0.42, 8),
        pillarMat.clone()
      );
      bollard.position.set(bx, 0.21, bz);
      this.stageGroup.add(bollard);
      const top = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 10, 10),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? "#38bdf8" : "#f472b6" })
      );
      top.position.set(bx, 0.45, bz);
      this.stageGroup.add(top);
    }
  }

  applyLighting(cfg: LightingConfig): void {
    this.keyLight.color.set(cfg.keyColor);
    this.keyLight.intensity = cfg.keyIntensity;
    this.keyLight.castShadow = cfg.shadowsEnabled;

    const az = THREE.MathUtils.degToRad(cfg.keyAzimuthDeg);
    const el = THREE.MathUtils.degToRad(cfg.keyElevationDeg);
    const dist = 10;
    this.keyLight.position.set(
      Math.cos(el) * Math.sin(az) * dist,
      Math.max(1, Math.sin(el) * dist),
      Math.cos(el) * Math.cos(az) * dist
    );

    this.fillLight.color.set(cfg.fillColor);
    this.fillLight.groundColor.set(cfg.groundColor);
    this.fillLight.intensity = cfg.fillIntensity;

    this.rimLight.color.set(cfg.rimColor);
    this.rimLight.intensity = cfg.rimIntensity;
    this.rimLight.position.set(-this.keyLight.position.x * 0.75, 3.8, -this.keyLight.position.z * 0.75);

    this.skyMat.uniforms.uTopColor.value.set(cfg.skyTopColor);
    this.skyMat.uniforms.uBottomColor.value.set(cfg.skyBottomColor);
    this.skyMat.uniforms.uSunDir.value.copy(this.keyLight.position).normalize();
    this.skyMat.uniforms.uSunColor.value.set(cfg.keyColor);

    const topCol = new THREE.Color(cfg.skyTopColor);
    const lum = 0.299 * topCol.r + 0.587 * topCol.g + 0.114 * topCol.b;
    this.isNight = lum < 0.22 || cfg.preset === "neon_night" || cfg.preset === "dramatic";

    if (this.primaryFloorMat) {
      this.primaryFloorMat.color.set(cfg.groundColor);
    }

    if (cfg.fogEnabled) {
      this.scene.fog = new THREE.Fog(cfg.fogColor, cfg.fogNear, cfg.fogFar);
    } else {
      this.scene.fog = null;
    }

    // Rebuild dynamic scene lights with addressable anchors & editor bulb handles
    this.clearGroup(this.dynamicLightGroup);
    this.lightAnchors.clear();
    for (const dl of cfg.dynamicLights ?? []) {
      const anchor = new THREE.Group();
      anchor.position.set(dl.position[0], dl.position[1], dl.position[2]);
      anchor.name = `dynamic_light_${dl.id}`;
      anchor.userData = { pickKind: "light", id: dl.id };

      if (dl.enabled) {
        const light =
          dl.kind === "spot"
            ? new THREE.SpotLight(dl.color, dl.intensity, dl.distance, Math.PI / 4, 0.5)
            : new THREE.PointLight(dl.color, dl.intensity, dl.distance);
        anchor.add(light);
      }

      const handleGeo = new THREE.SphereGeometry(0.14, 12, 10);
      const handleMat = new THREE.MeshBasicMaterial({
        color: dl.enabled ? dl.color : "#64748b",
        wireframe: !dl.enabled,
        transparent: true,
        opacity: dl.enabled ? 0.92 : 0.65
      });
      const handle = new THREE.Mesh(handleGeo, handleMat);
      handle.name = `light_handle_${dl.id}`;
      handle.visible = this.showLightHelpers;
      handle.userData = { pickKind: "light", id: dl.id };
      anchor.add(handle);

      this.dynamicLightGroup.add(anchor);
      this.lightAnchors.set(dl.id, anchor);
    }
  }

  applyPostFx(cfg: PostFxConfig, quality: "low" | "medium" | "high"): void {
    this.renderer.toneMappingExposure = cfg.exposure ?? 1.02;
    this.bloomEnabled = cfg.bloomEnabled && quality !== "low";
    this.bloomPass.enabled = this.bloomEnabled;
    this.bloomPass.strength = cfg.bloomStrength;
    this.bloomPass.radius = cfg.bloomRadius;
    this.bloomPass.threshold = cfg.bloomThreshold;

    const mapSize = quality === "high" ? 2048 : quality === "medium" ? 1024 : 512;
    if (this.keyLight.shadow.mapSize.x !== mapSize) {
      this.keyLight.shadow.mapSize.set(mapSize, mapSize);
      this.keyLight.shadow.map?.dispose();
      this.keyLight.shadow.map = null;
    }
  }

  setSceneParticles(preset: SceneParticlePreset): void {
    if (this.activeParticlePreset === preset) return;
    this.activeParticlePreset = preset;

    if (this.sceneParticles) {
      this.scene.remove(this.sceneParticles.object);
      this.sceneParticles.dispose();
      this.sceneParticles = null;
    }

    const cfg = getSceneParticleConfig(preset);
    if (cfg) {
      this.sceneParticles = new ParticleEmitterInstance(cfg, true);
      this.scene.add(this.sceneParticles.object);
    }
  }

  private autoOptimizeEnvironment(root: THREE.Object3D, optimize: boolean): EnvironmentStats {
    let meshCount = 0;
    let triangleCount = 0;
    const tempBox = new THREE.Box3();
    const tempSize = new THREE.Vector3();

    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      meshCount++;
      const idx = mesh.geometry?.index;
      const posAttr = mesh.geometry?.attributes?.position;
      if (idx) {
        triangleCount += Math.round(idx.count / 3);
      } else if (posAttr) {
        triangleCount += Math.round(posAttr.count / 3);
      }

      if (optimize) {
        mesh.frustumCulled = true;
        mesh.receiveShadow = true;
        const mat = mesh.material as THREE.Material | undefined;
        const isTransparent = Boolean(mat && mat.transparent);
        tempBox.setFromObject(mesh);
        tempBox.getSize(tempSize);
        const isFlatHugeFloor = tempSize.y < 0.15 && Math.max(tempSize.x, tempSize.z) > 10;
        mesh.castShadow = !isTransparent && !isFlatHugeFloor;
      } else {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });

    const totalBox = new THREE.Box3().setFromObject(root);
    const totalSize = new THREE.Vector3();
    totalBox.getSize(totalSize);

    return {
      meshCount,
      triangleCount,
      dimensions: [
        Math.round(totalSize.x * 100) / 100,
        Math.round(totalSize.y * 100) / 100,
        Math.round(totalSize.z * 100) / 100
      ],
      optimized: optimize
    };
  }

  syncEnvironment(envAssetId: string | undefined, assets: AssetEntry[], autoOptimize = true): void {
    if (this.loadedEnvAssetId === envAssetId && this.loadedEnvAutoOpt === autoOptimize) return;
    this.loadedEnvAssetId = envAssetId;
    this.loadedEnvAutoOpt = autoOptimize;

    this.clearGroup(this.envGroup);

    if (!envAssetId) return;
    const asset = assets.find((a) => a.id === envAssetId && a.kind === "glb");
    if (!asset) return;

    this.gltfLoader.load(
      asset.url,
      (gltf) => {
        if (this.loadedEnvAssetId !== envAssetId) return;
        const root = gltf.scene;
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        box.getSize(size);
        // Normalize cm-scale tall props (e.g. Khronos Lantern.glb ~28 units tall)
        if (size.y > 16 && size.x < 18 && size.z < 18) {
          const factor = 2.8 / size.y;
          root.scale.multiplyScalar(factor);
          root.updateMatrixWorld(true);
          const scaledBox = new THREE.Box3().setFromObject(root);
          const center = new THREE.Vector3();
          scaledBox.getCenter(center);
          root.position.set(-1.15 - center.x, -scaledBox.min.y, -0.55 - center.z);
        } else {
          root.position.y -= box.min.y;
        }
        const stats = this.autoOptimizeEnvironment(root, autoOptimize);
        this.envGroup.add(root);
        this.onEnvironmentStats?.(stats);
      },
      undefined,
      (err) => {
        this.onError?.(`Error cargando escenario GLB '${asset.name}': ${String(err)}`);
      }
    );
  }

  resize(width: number, height: number): void {
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
  }

  update(dt: number, wind: THREE.Vector3): void {
    this.skyMat.uniforms.uTime.value += dt;
    this.sceneParticles?.update(dt, wind);
  }

  render(): void {
    if (this.bloomEnabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  setShowLightHelpers(visible: boolean): void {
    this.showLightHelpers = visible;
    for (const anchor of this.lightAnchors.values()) {
      const handle = anchor.children.find((c) => c.name.startsWith("light_handle_"));
      if (handle) handle.visible = visible;
    }
  }

  getLightObject(lightId: string): THREE.Object3D | null {
    return this.lightAnchors.get(lightId) ?? null;
  }

  getColliderObject(colliderId: string): THREE.Object3D | null {
    return this.colliderMeshes.get(colliderId) ?? null;
  }

  getTriggerObject(triggerId: string): THREE.Object3D | null {
    return this.triggerMeshes.get(triggerId) ?? null;
  }

  getPickableLightHandles(): THREE.Object3D[] {
    if (!this.showLightHelpers) return [];
    const handles: THREE.Object3D[] = [];
    for (const anchor of this.lightAnchors.values()) {
      const handle = anchor.children.find((c) => c.name.startsWith("light_handle_") && c.visible);
      if (handle) handles.push(handle);
    }
    return handles;
  }

  getPickableColliderHandles(): THREE.Object3D[] {
    if (!this.colliderHelperGroup.visible) return [];
    return Array.from(this.colliderMeshes.values());
  }

  getPickableTriggerHandles(): THREE.Object3D[] {
    if (!this.triggerHelperGroup.visible) return [];
    return Array.from(this.triggerMeshes.values());
  }

  syncTriggerHelpers(triggers: SceneTrigger[], visible: boolean): void {
    this.clearGroup(this.triggerHelperGroup);
    this.triggerMeshes.clear();
    this.triggerHelperGroup.visible = visible;
    if (!visible || triggers.length === 0) return;

    for (const tr of triggers) {
      const r = Math.max(0.3, tr.radius);
      const color = tr.color || (tr.kind === "interact" ? "#f59e0b" : "#10b981");
      const group = new THREE.Group();
      group.position.set(tr.position[0], tr.position[1], tr.position[2]);
      group.scale.set(r, 1, r);
      group.name = `trigger_helper_${tr.id}`;
      group.userData = { pickKind: "trigger", id: tr.id };

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.88, 1.0, 36),
        new THREE.MeshBasicMaterial({
          color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: tr.enabled ? 0.75 : 0.25,
          depthWrite: false
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      ring.userData = { pickKind: "trigger", id: tr.id };
      group.add(ring);

      const cylinder = new THREE.Mesh(
        new THREE.CylinderGeometry(1.0, 1.0, 1.35, 24, 1, true),
        new THREE.MeshBasicMaterial({
          color,
          wireframe: true,
          transparent: true,
          opacity: tr.enabled ? 0.35 : 0.14,
          depthWrite: false
        })
      );
      cylinder.position.y = 0.675;
      cylinder.userData = { pickKind: "trigger", id: tr.id };
      group.add(cylinder);

      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: tr.enabled ? 0.85 : 0.3,
          depthWrite: false
        })
      );
      beacon.position.y = 0.75;
      beacon.scale.set(1 / r, 1, 1 / r);
      beacon.userData = { pickKind: "trigger", id: tr.id };
      group.add(beacon);

      this.triggerHelperGroup.add(group);
      this.triggerMeshes.set(tr.id, group);
    }
  }

  syncColliderHelpers(colliders: SceneCollider[], visible: boolean): void {
    this.clearGroup(this.colliderHelperGroup);
    this.colliderMeshes.clear();
    this.colliderHelperGroup.visible = visible;
    if (!visible || colliders.length === 0) return;

    for (const col of colliders) {
      const geo =
        col.shape === "sphere"
          ? new THREE.SphereGeometry(0.5, 16, 12)
          : new THREE.BoxGeometry(1, 1, 1);
      const mat = new THREE.MeshBasicMaterial({
        color: "#22d3ee",
        wireframe: true,
        transparent: true,
        opacity: 0.65,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(col.position[0], col.position[1], col.position[2]);
      if (col.shape === "sphere") {
        const d = Math.max(0.4, col.size[0]);
        mesh.scale.set(d, d, d);
      } else {
        mesh.scale.set(
          Math.max(0.1, col.size[0]),
          Math.max(0.1, col.size[1]),
          Math.max(0.1, col.size[2])
        );
      }
      mesh.name = `collider_helper_${col.id}`;
      mesh.userData = { pickKind: "collider", id: col.id };
      this.colliderHelperGroup.add(mesh);
      this.colliderMeshes.set(col.id, mesh);
    }
  }

  setShowGrid(visible: boolean): void {
    this.editorGrid.visible = visible;
  }

  getShowGrid(): boolean {
    return this.editorGrid.visible;
  }

  dispose(): void {
    this.sceneParticles?.dispose();
    this.clearGroup(this.stageGroup);
    this.clearGroup(this.dynamicLightGroup);
    this.lightAnchors.clear();
    this.clearGroup(this.colliderHelperGroup);
    this.colliderMeshes.clear();
    this.clearGroup(this.triggerHelperGroup);
    this.triggerMeshes.clear();
    this.clearGroup(this.envGroup);
    this.editorGrid.geometry.dispose();
    const gridMat = this.editorGrid.material;
    if (Array.isArray(gridMat)) gridMat.forEach((m) => m.dispose());
    else gridMat.dispose();
    this.floorTexture?.dispose();
    this.skyMat.dispose();
    this.skyMesh.geometry.dispose();
    this.composer.dispose();
  }
}
