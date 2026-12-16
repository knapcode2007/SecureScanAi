import * as THREE from 'three';
import type { ProceduralTextureSet } from './proceduralTextures';

export type SceneFinishPreset = 'obsidian' | 'titanium' | 'emerald';

export interface CoreMaterialLibrary {
  chassisMat: THREE.MeshStandardMaterial;
  brushedMetalMat: THREE.MeshPhysicalMaterial;
  darkCeramicMat: THREE.MeshStandardMaterial;
  accentTrimMat: THREE.MeshPhysicalMaterial;
  crystalShellMat: THREE.MeshPhysicalMaterial;
  neuralKernelMat: THREE.MeshStandardMaterial;
  conduitMat: THREE.MeshStandardMaterial;
  emitterNodeMat: THREE.MeshStandardMaterial;
  floorDeckMat: THREE.MeshStandardMaterial;
  ringDecalMat: THREE.MeshBasicMaterial;
  contactShadowMat: THREE.MeshBasicMaterial;
  applyFinish: (finish: SceneFinishPreset) => void;
  setThreatTint: (riskRatio: number, hoveredPartId: string | null) => void;
  dispose: () => void;
}

interface FinishSpec {
  chassisColor: number;
  chassisRoughness: number;
  chassisMetalness: number;
  metalColor: number;
  metalRoughness: number;
  metalMetalness: number;
  ceramicColor: number;
  accentColor: number;
  accentEmissive: number;
  crystalColor: number;
  attenuationColor: number;
  ringColor: number;
}

const FINISH_PRESETS: Record<SceneFinishPreset, FinishSpec> = {
  obsidian: {
    chassisColor: 0x050505,
    chassisRoughness: 0.58,
    chassisMetalness: 0.32,
    metalColor: 0x737373,
    metalRoughness: 0.22,
    metalMetalness: 0.92,
    ceramicColor: 0x020202,
    accentColor: 0xd4d4d8,
    accentEmissive: 0x52525b,
    crystalColor: 0x262626,
    attenuationColor: 0x171717,
    ringColor: 0x71717a,
  },
  titanium: {
    chassisColor: 0x121214,
    chassisRoughness: 0.5,
    chassisMetalness: 0.42,
    metalColor: 0xe4e4e7,
    metalRoughness: 0.16,
    metalMetalness: 0.96,
    ceramicColor: 0x050506,
    accentColor: 0xffffff,
    accentEmissive: 0x71717a,
    crystalColor: 0xd4d4d8,
    attenuationColor: 0x3f3f46,
    ringColor: 0xa1a1aa,
  },
  emerald: {
    chassisColor: 0x040705,
    chassisRoughness: 0.6,
    chassisMetalness: 0.28,
    metalColor: 0x86efac,
    metalRoughness: 0.2,
    metalMetalness: 0.9,
    ceramicColor: 0x020302,
    accentColor: 0x34d399,
    accentEmissive: 0x059669,
    crystalColor: 0x6ee7b7,
    attenuationColor: 0x10b981,
    ringColor: 0x10b981,
  },
};

const _baseAccent = new THREE.Color();
const _threatColor = new THREE.Color(0xf97316);
const _criticalColor = new THREE.Color(0xef4444);

export function createCoreMaterialLibrary(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): CoreMaterialLibrary {
  const initial = FINISH_PRESETS.obsidian;

  // Matte-satin pure black chassis
  const chassisMat = new THREE.MeshStandardMaterial({
    color: initial.chassisColor,
    roughness: initial.chassisRoughness,
    metalness: initial.chassisMetalness,
    bumpMap: textures.brushedBump,
    bumpScale: 0.02,
    flatShading: true,
  });

  // High-metalness brushed monochrome collar & gimbal frame
  const brushedMetalMat = new THREE.MeshPhysicalMaterial({
    color: initial.metalColor,
    roughness: initial.metalRoughness,
    metalness: initial.metalMetalness,
    anisotropy: 0.75,
    anisotropyRotation: Math.PI / 4,
    clearcoat: 0.3,
    clearcoatRoughness: 0.2,
    bumpMap: textures.brushedBump,
    bumpScale: 0.012,
    flatShading: true,
  });

  // Deep matte black ceramic core housing
  const darkCeramicMat = new THREE.MeshStandardMaterial({
    color: initial.ceramicColor,
    roughness: 0.78,
    metalness: 0.12,
    flatShading: true,
  });

  // Monochrome pixel accent trim
  const accentTrimMat = new THREE.MeshPhysicalMaterial({
    color: initial.accentColor,
    emissive: initial.accentEmissive,
    emissiveIntensity: 0.75,
    roughness: 0.2,
    metalness: 0.85,
    clearcoat: 0.8,
  });

  // Smoked obsidian crystal shield
  const crystalShellMat = new THREE.MeshPhysicalMaterial({
    color: initial.crystalColor,
    roughness: 0.08,
    metalness: 0.04,
    transmission: isSoftwareGl ? 0 : 0.88,
    transparent: true,
    opacity: isSoftwareGl ? 0.42 : 1,
    ior: 1.65,
    thickness: 1.4,
    attenuationColor: new THREE.Color(initial.attenuationColor),
    attenuationDistance: 2.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    flatShading: true,
    depthWrite: false,
  });

  // Inner neural defense kernel
  const neuralKernelMat = new THREE.MeshStandardMaterial({
    color: initial.accentColor,
    emissive: initial.accentEmissive,
    emissiveIntensity: 1.35,
    roughness: 0.25,
    metalness: 0.65,
    flatShading: true,
  });

  // Black conduit cables
  const conduitMat = new THREE.MeshStandardMaterial({
    color: 0x0a0a0a,
    emissive: initial.accentEmissive,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.75,
  });

  // Instanced emitter pins (uses instanceColor)
  const emitterNodeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x27272a,
    emissiveIntensity: 0.4,
    roughness: 0.25,
    metalness: 0.8,
    flatShading: true,
  });

  // Ground telemetry deck with pixelated pure-black radar grid
  const floorDeckMat = new THREE.MeshStandardMaterial({
    map: textures.floorGrid,
    roughness: 0.85,
    metalness: 0.15,
  });

  // Coplanar ring accent with polygonOffset
  const ringDecalMat = new THREE.MeshBasicMaterial({
    color: initial.ringColor,
    transparent: true,
    opacity: 0.45,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    depthWrite: false,
  });

  // Soft radial contact shadow beneath plinth
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });

  let activeFinish: SceneFinishPreset = 'obsidian';

  const applyFinish = (finish: SceneFinishPreset) => {
    activeFinish = finish;
    const spec = FINISH_PRESETS[finish];
    chassisMat.color.setHex(spec.chassisColor);
    chassisMat.roughness = spec.chassisRoughness;
    chassisMat.metalness = spec.chassisMetalness;

    brushedMetalMat.color.setHex(spec.metalColor);
    brushedMetalMat.roughness = spec.metalRoughness;
    brushedMetalMat.metalness = spec.metalMetalness;

    darkCeramicMat.color.setHex(spec.ceramicColor);

    accentTrimMat.color.setHex(spec.accentColor);
    accentTrimMat.emissive.setHex(spec.accentEmissive);

    crystalShellMat.color.setHex(spec.crystalColor);
    crystalShellMat.attenuationColor.setHex(spec.attenuationColor);

    neuralKernelMat.color.setHex(spec.accentColor);
    neuralKernelMat.emissive.setHex(spec.accentEmissive);

    conduitMat.emissive.setHex(spec.accentEmissive);
    ringDecalMat.color.setHex(spec.ringColor);
  };

  const setThreatTint = (riskRatio: number, _hoveredPartId: string | null) => {
    const spec = FINISH_PRESETS[activeFinish];
    _baseAccent.setHex(spec.accentEmissive);
    if (riskRatio > 0.6) {
      neuralKernelMat.emissive.copy(_baseAccent).lerp(_criticalColor, 0.78);
      accentTrimMat.emissive.copy(_baseAccent).lerp(_criticalColor, 0.45);
    } else if (riskRatio > 0.25) {
      neuralKernelMat.emissive.copy(_baseAccent).lerp(_threatColor, 0.62);
      accentTrimMat.emissive.copy(_baseAccent).lerp(_threatColor, 0.35);
    } else {
      neuralKernelMat.emissive.copy(_baseAccent);
      accentTrimMat.emissive.copy(_baseAccent);
    }
  };

  const allMaterials = [
    chassisMat,
    brushedMetalMat,
    darkCeramicMat,
    accentTrimMat,
    crystalShellMat,
    neuralKernelMat,
    conduitMat,
    emitterNodeMat,
    floorDeckMat,
    ringDecalMat,
    contactShadowMat,
  ];

  return {
    chassisMat,
    brushedMetalMat,
    darkCeramicMat,
    accentTrimMat,
    crystalShellMat,
    neuralKernelMat,
    conduitMat,
    emitterNodeMat,
    floorDeckMat,
    ringDecalMat,
    contactShadowMat,
    applyFinish,
    setThreatTint,
    dispose: () => {
      allMaterials.forEach((m) => m.dispose());
    },
  };
}
