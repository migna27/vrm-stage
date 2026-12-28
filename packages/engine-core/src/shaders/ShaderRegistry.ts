import * as THREE from "three";
import type { ShaderOverrideConfig } from "@vrmstage/project-schema";

export const DEFAULT_CUSTOM_VERTEX_GLSL = `
varying vec3 vNormal;
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vUv = uv;
  vNormal = normalize(normalMatrix * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`.trim();

export const DEFAULT_CUSTOM_FRAGMENT_GLSL = `
uniform float uTime;
uniform vec3 uColor;
uniform vec3 uSecondaryColor;
uniform float uIntensity;
uniform float uRimPower;
uniform float uOpacity;
uniform float uSpeed;

varying vec3 vNormal;
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  float fresnel = pow(1.0 - max(dot(normalize(vNormal), viewDir), 0.0), uRimPower);
  float wave = 0.5 + 0.5 * sin(vWorldPos.y * 8.0 - uTime * uSpeed * 2.5);
  vec3 col = mix(uColor, uSecondaryColor, wave) * (0.45 + fresnel * uIntensity * 1.4);
  gl_FragColor = vec4(col, clamp(uOpacity, 0.05, 1.0));
}
`.trim();

const BASE_VERTEX = `
#include <common>
#include <skinning_pars_vertex>
varying vec3 vNormalView;
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vUv = uv;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  vNormalView = normalize(normalMatrix * objectNormal);

  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 worldPosition = modelMatrix * vec4(transformed, 1.0);
  vWorldPos = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

const HOLOGRAM_FRAGMENT = `
uniform float uTime;
uniform vec3 uColor;
uniform vec3 uSecondaryColor;
uniform float uIntensity;
uniform float uRimPower;
uniform float uOpacity;
uniform float uSpeed;

varying vec3 vNormalView;
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vec3 n = normalize(vNormalView);
  float fresnel = pow(1.0 - abs(n.z), uRimPower);
  float scanline = 0.55 + 0.45 * sin(vWorldPos.y * 42.0 - uTime * uSpeed * 4.0);
  float glitch = smoothstep(0.92, 1.0, sin(vWorldPos.y * 9.0 + uTime * uSpeed * 3.0));
  vec3 base = mix(uColor, uSecondaryColor, fresnel * 0.8 + glitch * 0.4);
  vec3 color = base * (0.55 + fresnel * 1.65 * uIntensity) * scanline;
  float alpha = clamp((0.25 + fresnel * 0.75) * uOpacity, 0.08, 1.0);
  gl_FragColor = vec4(color, alpha);
}
`;

const NEON_EMISSIVE_FRAGMENT = `
uniform float uTime;
uniform vec3 uColor;
uniform vec3 uSecondaryColor;
uniform float uIntensity;
uniform float uRimPower;
uniform float uOpacity;
uniform float uSpeed;

varying vec3 vNormalView;
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vec3 n = normalize(vNormalView);
  float fresnel = pow(1.0 - abs(n.z), uRimPower);
  float pulse = 0.82 + 0.18 * sin(uTime * uSpeed * 2.5 + vWorldPos.y * 3.0);
  vec3 col = mix(uColor, uSecondaryColor, fresnel) * uIntensity * pulse * 1.35;
  gl_FragColor = vec4(col, clamp(uOpacity, 0.1, 1.0));
}
`;

const CRYSTAL_GHOST_FRAGMENT = `
uniform float uTime;
uniform vec3 uColor;
uniform vec3 uSecondaryColor;
uniform float uIntensity;
uniform float uRimPower;
uniform float uOpacity;
uniform float uSpeed;

varying vec3 vNormalView;
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vec3 n = normalize(vNormalView);
  float fresnel = pow(1.0 - abs(n.z), uRimPower);
  float shimmer = 0.7 + 0.3 * sin(vWorldPos.x * 10.0 + vWorldPos.y * 12.0 + uTime * uSpeed * 2.0);
  vec3 col = mix(uColor * 0.5, uSecondaryColor * 1.4, fresnel) * shimmer * uIntensity;
  float alpha = clamp((0.18 + fresnel * 0.85) * uOpacity, 0.06, 0.96);
  gl_FragColor = vec4(col, alpha);
}
`;

const RIM_GLOW_FRAGMENT = `
uniform float uTime;
uniform vec3 uColor;
uniform vec3 uSecondaryColor;
uniform float uIntensity;
uniform float uRimPower;
uniform float uOpacity;
uniform float uSpeed;

varying vec3 vNormalView;
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vec3 n = normalize(vNormalView);
  float light = clamp(dot(n, normalize(vec3(0.4, 0.75, 0.6))) * 0.5 + 0.5, 0.0, 1.0);
  float toon = step(0.55, light) * 0.35 + 0.65;
  float rim = pow(1.0 - abs(n.z), uRimPower);
  float pulse = 0.9 + 0.1 * sin(uTime * uSpeed * 2.0);
  vec3 col = uColor * toon + uSecondaryColor * rim * uIntensity * 1.5 * pulse;
  gl_FragColor = vec4(col, clamp(uOpacity, 0.1, 1.0));
}
`;

const TOON_FLAT_FRAGMENT = `
uniform vec3 uColor;
uniform vec3 uSecondaryColor;
uniform float uIntensity;
uniform float uRimPower;
uniform float uOpacity;

varying vec3 vNormalView;

void main() {
  vec3 n = normalize(vNormalView);
  float ndl = dot(n, normalize(vec3(0.45, 0.8, 0.55)));
  float band = ndl > 0.35 ? 1.0 : (ndl > -0.15 ? 0.68 : 0.42);
  float rim = smoothstep(0.65, 0.92, 1.0 - abs(n.z));
  vec3 col = mix(uSecondaryColor * 0.4, uColor, band) * uIntensity + vec3(1.0) * rim * 0.25;
  gl_FragColor = vec4(col, clamp(uOpacity, 0.1, 1.0));
}
`;

export interface ManagedShaderMaterial {
  material: THREE.ShaderMaterial;
  dispose: () => void;
}

/**
 * Manages built-in stylized GLSL shaders and user-authored Custom GLSL shaders.
 * Stores original materials on each mesh's userData so switching back to "original" is lossless.
 */
export class ShaderRegistry {
  private activeMaterials = new Set<THREE.ShaderMaterial>();
  private elapsed = 0;

  update(dt: number): void {
    this.elapsed += dt;
    for (const mat of this.activeMaterials) {
      if (mat.uniforms.uTime) {
        mat.uniforms.uTime.value = this.elapsed;
      }
    }
  }

  createMaterial(config: ShaderOverrideConfig): THREE.ShaderMaterial {
    let vertexShader = BASE_VERTEX;
    let fragmentShader = RIM_GLOW_FRAGMENT;
    let transparent = config.opacity < 0.99;
    let blending: THREE.Blending = THREE.NormalBlending;
    let depthWrite = true;

    switch (config.preset) {
      case "hologram":
        fragmentShader = HOLOGRAM_FRAGMENT;
        transparent = true;
        blending = THREE.AdditiveBlending;
        depthWrite = false;
        break;
      case "neon_emissive":
        fragmentShader = NEON_EMISSIVE_FRAGMENT;
        transparent = config.opacity < 0.99;
        break;
      case "crystal_ghost":
        fragmentShader = CRYSTAL_GHOST_FRAGMENT;
        transparent = true;
        depthWrite = false;
        break;
      case "rim_glow":
        fragmentShader = RIM_GLOW_FRAGMENT;
        break;
      case "toon_flat":
        fragmentShader = TOON_FLAT_FRAGMENT;
        break;
      case "custom_glsl":
        vertexShader = config.customVertexGlsl?.trim() || DEFAULT_CUSTOM_VERTEX_GLSL;
        fragmentShader = config.customFragmentGlsl?.trim() || DEFAULT_CUSTOM_FRAGMENT_GLSL;
        transparent = config.opacity < 0.99;
        break;
      default:
        break;
    }

    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent,
      blending,
      depthWrite,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: this.elapsed },
        uColor: { value: new THREE.Color(config.color || "#60a5fa") },
        uSecondaryColor: { value: new THREE.Color(config.secondaryColor || "#c084fc") },
        uIntensity: { value: config.intensity ?? 1.0 },
        uRimPower: { value: config.rimPower ?? 2.2 },
        uOpacity: { value: config.opacity ?? 0.92 },
        uSpeed: { value: config.speed ?? 1.5 }
      }
    });

    this.activeMaterials.add(material);
    return material;
  }

  applyToObject(root: THREE.Object3D, config?: ShaderOverrideConfig): void {
    const useOriginal = !config || config.preset === "original";

    // Clean up any previously created override material tracked on this root
    const prevOverride = root.userData.__vrmStageOverrideMaterial as THREE.ShaderMaterial | undefined;
    if (prevOverride) {
      this.activeMaterials.delete(prevOverride);
      prevOverride.dispose();
      delete root.userData.__vrmStageOverrideMaterial;
    }

    let nextMat: THREE.ShaderMaterial | undefined;
    if (!useOriginal && config) {
      nextMat = this.createMaterial(config);
      root.userData.__vrmStageOverrideMaterial = nextMat;
    }

    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (!mesh.userData.__vrmStageOriginalMaterial) {
        mesh.userData.__vrmStageOriginalMaterial = mesh.material;
      }
      if (useOriginal) {
        mesh.material = mesh.userData.__vrmStageOriginalMaterial;
      } else if (nextMat) {
        mesh.material = nextMat;
      }
    });
  }

  dispose(): void {
    for (const mat of this.activeMaterials) {
      mat.dispose();
    }
    this.activeMaterials.clear();
  }
}
