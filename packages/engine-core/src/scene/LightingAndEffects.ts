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
  SceneParticlePreset
} from "@vrmstage/project-schema";
import {
  getSceneParticleConfig,
  ParticleEmitterInstance
} from "../particles/ParticleSystem.js";

const SKY_VERTEX = `
varying vec3 vWorldPosition;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPosition = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SKY_FRAGMENT = `
uniform vec3 uTopColor;
uniform vec3 uBottomColor;
varying vec3 vWorldPosition;
void main() {
  float h = normalize(vWorldPosition).y;
  float t = smoothstep(-0.1, 0.72, h);
  vec3 col = mix(uBottomColor, uTopColor, t);
  gl_FragColor = vec4(col, 1.0);
}
`;

/**
 * Manages 3-point anime/studio lighting (Key + Hemisphere Fill + Rim),
 * dynamic point/spot lights, sky dome gradient, stage floor + GLB environment loader,
 * GPU post-processing (Bloom + ToneMapping), and global scene particles.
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
  private floorGroup: THREE.Group;
  private floorMat: THREE.MeshStandardMaterial;
  private dynamicLightGroup: THREE.Group;
  private envGroup: THREE.Group;
  private loadedEnvAssetId: string | undefined;
  private gltfLoader = new GLTFLoader();

  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private bloomEnabled = true;

  private activeParticlePreset: SceneParticlePreset = "none";
  private sceneParticles: ParticleEmitterInstance | null = null;
  private onError?: (msg: string) => void;

  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    camera: THREE.PerspectiveCamera,
    onError?: (msg: string) => void
  ) {
    this.scene = scene;
    this.renderer = renderer;
    this.camera = camera;
    this.onError = onError;

    // 3-Point Studio/Anime Lighting
    this.keyLight = new THREE.DirectionalLight("#fff4e0", 2.2);
    this.keyLight.position.set(5, 8, 5);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 30;
    const d = 7;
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

    // Sky Dome
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color("#312e81") },
        uBottomColor: { value: new THREE.Color("#fb923c") }
      }
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(85, 24, 16), this.skyMat);
    this.scene.add(this.skyMesh);

    // Stylized Stage Floor
    this.floorGroup = new THREE.Group();
    this.floorMat = new THREE.MeshStandardMaterial({
      color: "#1e293b",
      roughness: 0.65,
      metalness: 0.15
    });
    const floorDisk = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 0.12, 48), this.floorMat);
    floorDisk.position.y = -0.06;
    floorDisk.receiveShadow = true;
    this.floorGroup.add(floorDisk);

    const grid = new THREE.GridHelper(24, 24, "#64748b", "#334155");
    grid.position.y = 0.002;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.28;
    this.floorGroup.add(grid);

    // Subtle glowing stage center ring
    const stageRing = new THREE.Mesh(
      new THREE.RingGeometry(1.45, 1.52, 48),
      new THREE.MeshBasicMaterial({
        color: "#38bdf8",
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.32
      })
    );
    stageRing.rotation.x = -Math.PI / 2;
    stageRing.position.y = 0.004;
    this.floorGroup.add(stageRing);

    this.scene.add(this.floorGroup);

    // Dynamic lights & external environment containers
    this.dynamicLightGroup = new THREE.Group();
    this.scene.add(this.dynamicLightGroup);
    this.envGroup = new THREE.Group();
    this.scene.add(this.envGroup);

    // Post-processing composer
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.45, 0.55, 0.78);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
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
    // Place rim light opposite the key light azimuth for dramatic silhouette separation
    this.rimLight.position.set(-this.keyLight.position.x * 0.75, 3.8, -this.keyLight.position.z * 0.75);

    this.skyMat.uniforms.uTopColor.value.set(cfg.skyTopColor);
    this.skyMat.uniforms.uBottomColor.value.set(cfg.skyBottomColor);
    this.floorMat.color.set(cfg.groundColor);

    if (cfg.fogEnabled) {
      this.scene.fog = new THREE.Fog(cfg.fogColor, cfg.fogNear, cfg.fogFar);
    } else {
      this.scene.fog = null;
    }

    // Rebuild dynamic scene lights
    while (this.dynamicLightGroup.children.length > 0) {
      this.dynamicLightGroup.remove(this.dynamicLightGroup.children[0]);
    }
    for (const dl of cfg.dynamicLights ?? []) {
      if (!dl.enabled) continue;
      const light =
        dl.kind === "spot"
          ? new THREE.SpotLight(dl.color, dl.intensity, dl.distance, Math.PI / 4, 0.5)
          : new THREE.PointLight(dl.color, dl.intensity, dl.distance);
      light.position.set(dl.position[0], dl.position[1], dl.position[2]);
      this.dynamicLightGroup.add(light);
    }
  }

  applyPostFx(cfg: PostFxConfig, quality: "low" | "medium" | "high"): void {
    this.renderer.toneMappingExposure = cfg.exposure ?? 1.05;
    this.bloomEnabled = cfg.bloomEnabled && quality !== "low";
    this.bloomPass.enabled = this.bloomEnabled;
    this.bloomPass.strength = cfg.bloomStrength;
    this.bloomPass.radius = cfg.bloomRadius;
    this.bloomPass.threshold = cfg.bloomThreshold;

    // Adjust shadow map resolution by quality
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

  syncEnvironment(envAssetId: string | undefined, assets: AssetEntry[]): void {
    if (this.loadedEnvAssetId === envAssetId) return;
    this.loadedEnvAssetId = envAssetId;

    while (this.envGroup.children.length > 0) {
      this.envGroup.remove(this.envGroup.children[0]);
    }

    if (!envAssetId) return;
    const asset = assets.find((a) => a.id === envAssetId && a.kind === "glb");
    if (!asset) return;

    this.gltfLoader.load(
      asset.url,
      (gltf) => {
        if (this.loadedEnvAssetId !== envAssetId) return;
        gltf.scene.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.receiveShadow = true;
            obj.castShadow = true;
          }
        });
        this.envGroup.add(gltf.scene);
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
    this.sceneParticles?.update(dt, wind);
  }

  render(): void {
    if (this.bloomEnabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose(): void {
    this.sceneParticles?.dispose();
    this.skyMat.dispose();
    this.skyMesh.geometry.dispose();
    this.floorMat.dispose();
    this.composer.dispose();
  }
}
