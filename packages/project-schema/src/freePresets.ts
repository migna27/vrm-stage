import type { AssetEntry, Vec3, VrmBoneName } from "./types.js";

export type FreeAssetRole = "avatar" | "animation" | "accessory" | "environment";

export interface FreeAssetPreset {
  id: string;
  name: string;
  description: string;
  kind: "vrm" | "vrma" | "glb";
  role: FreeAssetRole;
  url: string;
  fallbackUrl?: string;
  license: string;
  author: string;
  sourceUrl: string;
  sizeLabel: string;
  offlineBundled?: boolean;
  defaultBone?: VrmBoneName;
  defaultPosition?: Vec3;
  defaultScale?: Vec3;
  tags: string[];
}

/**
 * Curated catalog of real, verified open-license VRM avatars, VRMA animations,
 * and Khronos glTF PBR props/environments ready for 1-click import inside VRMStage.
 */
export const FREE_ASSET_CATALOG: FreeAssetPreset[] = [
  // === REAL VRM AVATARS (3) ===
  {
    id: "preset_vrm_seedsan",
    name: "Seed-san (VRM 1.0 Oficial)",
    description: "Avatar oficial de especificación VRM 1.0 con SpringBones y blendshapes completos.",
    kind: "vrm",
    role: "avatar",
    url: "https://cdn.jsdelivr.net/gh/vrm-c/vrm-specification@master/samples/Seed-san/vrm/Seed-san.vrm",
    fallbackUrl:
      "https://raw.githubusercontent.com/vrm-c/vrm-specification/master/samples/Seed-san/vrm/Seed-san.vrm",
    license: "VRM Public License 1.0",
    author: "VirtualCast, Inc.",
    sourceUrl: "https://github.com/vrm-c/vrm-specification",
    sizeLabel: "10.9 MB",
    tags: ["vrm1", "oficial", "anime", "springbones"]
  },
  {
    id: "preset_vrm_pixiv_sample",
    name: "VRM 1.0 Sample (pixiv)",
    description: "Modelo de referencia de @pixiv/three-vrm con restricciones de torsión y MToon.",
    kind: "vrm",
    role: "avatar",
    url: "https://cdn.jsdelivr.net/gh/pixiv/three-vrm@dev/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm",
    fallbackUrl:
      "https://raw.githubusercontent.com/pixiv/three-vrm/dev/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm",
    license: "MIT",
    author: "pixiv Inc.",
    sourceUrl: "https://github.com/pixiv/three-vrm",
    sizeLabel: "10.7 MB",
    tags: ["vrm1", "pixiv", "mit", "mtoon"]
  },
  {
    id: "preset_vrm_shibu_cc0",
    name: "Sendagaya Shibu (Ligero)",
    description: "Avatar VRoid ligero de dominio público ideal para pruebas rápidas y escenas web.",
    kind: "vrm",
    role: "avatar",
    url: "https://cdn.jsdelivr.net/gh/harukaappscreate/vrm-retro-viewer@main/web/sample.vrm",
    fallbackUrl:
      "https://raw.githubusercontent.com/harukaappscreate/vrm-retro-viewer/main/web/sample.vrm",
    license: "CC0-1.0",
    author: "VRoid / CC0 Public Domain",
    sourceUrl: "https://github.com/harukaappscreate/vrm-retro-viewer",
    sizeLabel: "4.1 MB",
    tags: ["cc0", "ligero", "vroid", "anime"]
  },

  // === REAL VRMA ANIMATIONS (6) ===
  {
    id: "preset_vrma_pixiv_test",
    name: "Demo Oficial VRMA (Offline)",
    description: "Clip VRMA incluido localmente para pruebas inmediatas sin conexión a internet.",
    kind: "vrma",
    role: "animation",
    url: "./presets/test.vrma",
    fallbackUrl:
      "https://cdn.jsdelivr.net/gh/pixiv/three-vrm@dev/packages/three-vrm-animation/examples/models/test.vrma",
    license: "MIT",
    author: "pixiv Inc.",
    sourceUrl: "https://github.com/pixiv/three-vrm",
    sizeLabel: "12 KB",
    offlineBundled: true,
    tags: ["offline", "demo", "pixiv", "mit"]
  },
  {
    id: "preset_vrma_relax",
    name: "Postura Relajada",
    description: "Animación suave de espera natural para escenas de diálogo o descanso.",
    kind: "vrma",
    role: "animation",
    url: "https://cdn.jsdelivr.net/gh/tk256ailab/vrm-viewer@main/VRMA/Relax.vrma",
    license: "MIT",
    author: "tk256ailab",
    sourceUrl: "https://github.com/tk256ailab/vrm-viewer",
    sizeLabel: "118 KB",
    tags: ["idle", "relax", "dialogo"]
  },
  {
    id: "preset_vrma_goodbye",
    name: "Saludo / Despedida",
    description: "Saludo amplio con la mano perfecto para introducciones y finales de novela visual.",
    kind: "vrma",
    role: "animation",
    url: "https://cdn.jsdelivr.net/gh/tk256ailab/vrm-viewer@main/VRMA/Goodbye.vrma",
    license: "MIT",
    author: "tk256ailab",
    sourceUrl: "https://github.com/tk256ailab/vrm-viewer",
    sizeLabel: "118 KB",
    tags: ["saludo", "wave", "intro"]
  },
  {
    id: "preset_vrma_clapping",
    name: "Aplaudir",
    description: "Animación expresiva de aplauso para celebraciones, reacciones o finales felices.",
    kind: "vrma",
    role: "animation",
    url: "https://cdn.jsdelivr.net/gh/tk256ailab/vrm-viewer@main/VRMA/Clapping.vrma",
    license: "MIT",
    author: "tk256ailab",
    sourceUrl: "https://github.com/tk256ailab/vrm-viewer",
    sizeLabel: "118 KB",
    tags: ["aplauso", "feliz", "reaccion"]
  },
  {
    id: "preset_vrma_jump",
    name: "Salto Alegre",
    description: "Salto energético para escenas cómicas, victorias o misiones completadas.",
    kind: "vrma",
    role: "animation",
    url: "https://cdn.jsdelivr.net/gh/tk256ailab/vrm-viewer@main/VRMA/Jump.vrma",
    license: "MIT",
    author: "tk256ailab",
    sourceUrl: "https://github.com/tk256ailab/vrm-viewer",
    sizeLabel: "118 KB",
    tags: ["salto", "energia", "victoria"]
  },
  {
    id: "preset_vrma_thinking",
    name: "Pensativo",
    description: "Postura reflexiva ideal para misterios, decisiones ramificadas o investigación.",
    kind: "vrma",
    role: "animation",
    url: "https://cdn.jsdelivr.net/gh/tk256ailab/vrm-viewer@main/VRMA/Thinking.vrma",
    license: "MIT",
    author: "tk256ailab",
    sourceUrl: "https://github.com/tk256ailab/vrm-viewer",
    sizeLabel: "118 KB",
    tags: ["pensar", "misterio", "vn"]
  },

  // === REAL GLB PROPS / ACCESSORIES & ENVIRONMENTS (6) ===
  {
    id: "preset_glb_lantern",
    name: "Farol Antiguo PBR",
    description: "Farol detallado con materiales PBR metálicos; se normaliza automáticamente al suelo.",
    kind: "glb",
    role: "environment",
    url: "https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/Lantern/glTF-Binary/Lantern.glb",
    license: "CC0-1.0",
    author: "Microsoft & Frank Galligan (Khronos)",
    sourceUrl: "https://github.com/KhronosGroup/glTF-Sample-Assets",
    sizeLabel: "9.4 MB",
    tags: ["farol", "pbr", "escenario", "cc0"]
  },
  {
    id: "preset_glb_scifi_helmet",
    name: "Casco Sci-Fi PBR",
    description: "Casco futurista PBR pre-configurado para acoplarse al hueso head del personaje.",
    kind: "glb",
    role: "accessory",
    url: "https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/SciFiHelmet/glTF-Binary/SciFiHelmet.glb",
    license: "CC0-1.0",
    author: "Public Domain (Khronos)",
    sourceUrl: "https://github.com/KhronosGroup/glTF-Sample-Assets",
    sizeLabel: "3.1 MB",
    defaultBone: "head",
    defaultPosition: [0, 0.08, 0.02],
    defaultScale: [0.15, 0.15, 0.15],
    tags: ["casco", "scifi", "hueso", "cc0"]
  },
  {
    id: "preset_glb_boombox",
    name: "BoomBox Retro",
    description: "Reproductor clásico con texturas PBR listo para acoplar a rightHand.",
    kind: "glb",
    role: "accessory",
    url: "https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/BoomBox/glTF-Binary/BoomBox.glb",
    license: "CC0-1.0",
    author: "Public Domain (Khronos)",
    sourceUrl: "https://github.com/KhronosGroup/glTF-Sample-Assets",
    sizeLabel: "10.5 MB",
    defaultBone: "rightHand",
    defaultPosition: [0, -0.06, 0.08],
    defaultScale: [12, 12, 12],
    tags: ["retro", "musica", "mano", "cc0"]
  },
  {
    id: "preset_glb_water_bottle",
    name: "Botella Deportiva",
    description: "Prop PBR realista escalado para acoplar a leftHand.",
    kind: "glb",
    role: "accessory",
    url: "https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/WaterBottle/glTF-Binary/WaterBottle.glb",
    license: "CC0-1.0",
    author: "Public Domain (Khronos)",
    sourceUrl: "https://github.com/KhronosGroup/glTF-Sample-Assets",
    sizeLabel: "9.0 MB",
    defaultBone: "leftHand",
    defaultPosition: [0, -0.02, 0.05],
    defaultScale: [0.9, 0.9, 0.9],
    tags: ["prop", "botella", "mano", "cc0"]
  },
  {
    id: "preset_glb_chair",
    name: "Sillón Damasco PBR",
    description: "Mobiliario de alta calidad PBR ideal para interiores o escenas de estudio.",
    kind: "glb",
    role: "environment",
    url: "https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/ChairDamaskPurplegold/glTF-Binary/ChairDamaskPurplegold.glb",
    license: "CC-BY-4.0",
    author: "Wayfair (Khronos)",
    sourceUrl: "https://github.com/KhronosGroup/glTF-Sample-Assets",
    sizeLabel: "3.8 MB",
    tags: ["mueble", "sillon", "interior", "cc-by"]
  },
  {
    id: "preset_glb_fox",
    name: "Zorro Low-Poly",
    description: "Modelo ligero estilizado ideal como acompañante o elemento de escenario.",
    kind: "glb",
    role: "environment",
    url: "https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/Fox/glTF-Binary/Fox.glb",
    license: "CC0-1.0 / CC-BY-4.0",
    author: "tomkranis & AsoboStudio (Khronos)",
    sourceUrl: "https://github.com/KhronosGroup/glTF-Sample-Assets",
    sizeLabel: "0.25 MB",
    tags: ["animal", "lowpoly", "ligero", "escenario"]
  }
];

export function freePresetToAssetEntry(preset: FreeAssetPreset): AssetEntry {
  return {
    id: preset.id,
    name: `${preset.name} [${preset.license}]`,
    kind: preset.kind,
    url: preset.url,
    addedAt: new Date().toISOString()
  };
}
