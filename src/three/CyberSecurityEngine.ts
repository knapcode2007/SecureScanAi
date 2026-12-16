import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import type { ScanHistoryRecord } from '../types/scanner';
import {
  createCoreMaterialLibrary,
  type SceneFinishPreset,
} from './materials';
import { createProceduralTextures } from './proceduralTextures';
import {
  buildSecurityCoreRig,
  type CorePartMetadata,
} from './securityCoreModel';

export type CameraPresetId = 'overview' | 'core' | 'radar' | 'low';

export interface HoverInspectionState {
  meta: CorePartMetadata;
  screenX: number;
  screenY: number;
}

export interface EngineCallbacks {
  onHoverChange?: (hover: HoverInspectionState | null) => void;
  onSelectPart?: (meta: CorePartMetadata) => void;
  onContextLostChange?: (lost: boolean) => void;
}

interface CameraPreset {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

const CAMERA_PRESETS: Record<CameraPresetId, CameraPreset> = {
  overview: {
    position: new THREE.Vector3(6.2, 4.4, 7.6),
    target: new THREE.Vector3(0, 2.05, 0),
  },
  core: {
    position: new THREE.Vector3(2.8, 2.75, 3.65),
    target: new THREE.Vector3(0, 2.38, 0),
  },
  radar: {
    position: new THREE.Vector3(0.1, 10.6, 4.2),
    target: new THREE.Vector3(0, 1.4, 0),
  },
  low: {
    position: new THREE.Vector3(-5.8, 1.65, 6.8),
    target: new THREE.Vector3(0, 2.25, 0),
  },
};

const _ndc = new THREE.Vector2();
const _projVec = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function isWebGLAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export class CyberSecurityEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private envRenderTarget: THREE.WebGLRenderTarget;
  private textures: ReturnType<typeof createProceduralTextures>;
  private materials: ReturnType<typeof createCoreMaterialLibrary>;
  private rig: ReturnType<typeof buildSecurityCoreRig>;

  private raycaster: THREE.Raycaster;
  private clock: THREE.Clock;
  private frameId = 0;
  private disposed = false;
  private isContextLost = false;

  // Dynamic smooth-damped state
  private targetExplode = 0;
  private currentExplode = 0;
  private targetRiskRatio = 0;
  private currentRiskRatio = 0;
  private hoveredPartId: string | null = null;
  private interactiveEnabled = false;
  private paused = false;
  private autoRotateEnabled = true;

  // Smooth camera transition state (cleared on arrival or user drag)
  private camGoalPos: THREE.Vector3 | null = null;
  private camGoalTarget: THREE.Vector3 | null = null;

  // Pointer tracking for raycasting & drag disambiguation
  private lastRaycastMs = 0;
  private pointerDownPos = { x: 0, y: 0 };
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: EngineCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(container.clientWidth || window.innerWidth, 1);
    const height = Math.max(container.clientHeight || window.innerHeight, 1);
    const pixelScale = 3;
    const renderWidth = Math.max(1, Math.floor(width / pixelScale));
    const renderHeight = Math.max(1, Math.floor(height / pixelScale));

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(renderWidth, renderHeight, false);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.imageRendering = 'pixelated';

    container.appendChild(this.renderer.domElement);

    // Scene & Pure-black horizon-matched exponential fog
    this.scene = new THREE.Scene();
    const bgHex = 0x000000;
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.FogExp2(bgHex, 0.048);

    // Camera
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    this.camera.position.copy(CAMERA_PRESETS.overview.position);

    // Studio RoomEnvironment IBL via PMREMGenerator (on every device)
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // 3-Point Warm/Monochrome Studio Rig (<= 3 shadow casters, zero blue fill)
    const keyLight = new THREE.DirectionalLight(0xfff5e6, 2.2);
    keyLight.position.set(6.5, 9.5, 5.5);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    const d = 7;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const hemiFill = new THREE.HemisphereLight(0xd4d4d8, 0x050505, 0.78);
    this.scene.add(hemiFill);

    const rimLight = new THREE.DirectionalLight(0xf4f4f5, 1.35);
    rimLight.position.set(-6, 5.5, -6.5);
    this.scene.add(rimLight);

    // Studio softbox area lights (neutral monochrome, skipped on software WebGL)
    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softboxA = new THREE.RectAreaLight(0xe4e4e7, 3.2, 4.5, 2.2);
      softboxA.position.set(4.5, 4.8, -3.8);
      softboxA.lookAt(0, 2.2, 0);
      this.scene.add(softboxA);

      const softboxB = new THREE.RectAreaLight(0xfff3e0, 2.4, 3.8, 2.0);
      softboxB.position.set(-4.8, 4.2, 3.5);
      softboxB.lookAt(0, 2.2, 0);
      this.scene.add(softboxB);
    }

    // Procedural textures, PBR materials & composite 9-part rig
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.materials = createCoreMaterialLibrary(this.textures, this.isSoftwareGl);
    this.rig = buildSecurityCoreRig(this.materials, this.isSoftwareGl);
    this.scene.add(this.rig.rootGroup);

    // Damped OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(CAMERA_PRESETS.overview.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 15.5;
    this.controls.minPolarAngle = 0.14;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.enablePan = false;
    this.controls.autoRotate = !this.isSoftwareGl;
    this.controls.autoRotateSpeed = 0.55;
    this.controls.enabled = false; // Enabled in interactive 3D mode

    this.controls.addEventListener('start', this.handleControlsStart);

    // Dedicated layer 1 raycaster for fast hover/click picking
    this.raycaster = new THREE.Raycaster();
    this.raycaster.layers.set(1);

    // Pre-compile shaders on hardware GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Event bindings
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('pointerleave', this.handlePointerLeave);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(container);
    window.addEventListener('resize', this.handleResize);

    this.clock = new THREE.Clock();
    this.tick();
  }

  private handleControlsStart = () => {
    // Immediately yield scripted camera presets when user grabs OrbitControls
    this.camGoalPos = null;
    this.camGoalTarget = null;
  };

  private handleContextLost = (event: Event) => {
    event.preventDefault();
    this.isContextLost = true;
    this.callbacks.onContextLostChange?.(true);
  };

  private handleContextRestored = () => {
    this.isContextLost = false;
    this.callbacks.onContextLostChange?.(false);
  };

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth || window.innerWidth, 1);
    const height = Math.max(this.container.clientHeight || window.innerHeight, 1);
    const pixelScale = 3;
    const renderWidth = Math.max(1, Math.floor(width / pixelScale));
    const renderHeight = Math.max(1, Math.floor(height / pixelScale));
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(renderWidth, renderHeight, false);
  };

  private pickObjectAtClient(
    clientX: number,
    clientY: number,
  ): CorePartMetadata | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_ndc, this.camera);
    const hits = this.raycaster.intersectObjects(
      this.rig.interactiveRoots,
      true,
    );
    for (const hit of hits) {
      const meta = hit.object.userData?.partMeta as
        | CorePartMetadata
        | undefined;
      if (meta) return meta;
    }
    return null;
  }

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.interactiveEnabled || this.disposed) return;
    const now = performance.now();
    if (now - this.lastRaycastMs < 40) return;
    this.lastRaycastMs = now;

    const meta = this.pickObjectAtClient(e.clientX, e.clientY);
    if (meta) {
      this.hoveredPartId = meta.id;
      this.renderer.domElement.style.cursor = 'pointer';
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.callbacks.onHoverChange?.({
        meta,
        screenX: e.clientX - rect.left,
        screenY: e.clientY - rect.top,
      });
    } else if (this.hoveredPartId !== null) {
      this.hoveredPartId = null;
      this.renderer.domElement.style.cursor = 'grab';
      this.callbacks.onHoverChange?.(null);
    }
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    if (this.interactiveEnabled && !this.hoveredPartId) {
      this.renderer.domElement.style.cursor = 'grabbing';
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (!this.interactiveEnabled || this.disposed) return;
    this.renderer.domElement.style.cursor = this.hoveredPartId
      ? 'pointer'
      : 'grab';

    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 6) return;

    const meta = this.pickObjectAtClient(e.clientX, e.clientY);
    if (meta) {
      this.callbacks.onSelectPart?.(meta);
    }
  };

  private handlePointerLeave = () => {
    if (this.hoveredPartId !== null) {
      this.hoveredPartId = null;
      this.callbacks.onHoverChange?.(null);
    }
    this.renderer.domElement.style.cursor = this.interactiveEnabled
      ? 'grab'
      : 'default';
  };

  // =========================================================================
  // Public Reactive State Setters (Called from React without re-creating GL)
  // =========================================================================
  public setInteractiveMode(enabled: boolean) {
    this.interactiveEnabled = enabled;
    this.controls.enabled = enabled;
    this.renderer.domElement.style.cursor = enabled ? 'grab' : 'default';
    if (!enabled) {
      this.hoveredPartId = null;
      this.callbacks.onHoverChange?.(null);
    }
  }

  public setExploded(value: number) {
    this.targetExplode = THREE.MathUtils.clamp(value, 0, 1);
  }

  public setFinish(preset: SceneFinishPreset) {
    this.materials.applyFinish(preset);
  }

  public setCameraPreset(preset: CameraPresetId) {
    const goal = CAMERA_PRESETS[preset];
    this.camGoalPos = goal.position.clone();
    this.camGoalTarget = goal.target.clone();
  }

  public setAutoRotate(enabled: boolean) {
    this.autoRotateEnabled = enabled;
    this.controls.autoRotate = !this.isSoftwareGl && enabled && !this.paused;
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
    this.controls.autoRotate =
      !this.isSoftwareGl && this.autoRotateEnabled && !paused;
  }

  public syncThreatData(records: ScanHistoryRecord[], avgRiskScore: number) {
    this.targetRiskRatio = THREE.MathUtils.clamp(avgRiskScore / 100, 0, 1);
    this.rig.syncScanRecords(records);
  }

  public resetView() {
    this.setExploded(0);
    this.setCameraPreset('overview');
  }

  // =========================================================================
  // Software-WebGL-Safe Paced Render Loop
  // =========================================================================
  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const rawDelta = this.clock.getDelta();
    const delta = Math.min(rawDelta, 0.08);
    const elapsed = this.clock.elapsedTime;

    // Frame-rate independent exponential damping (1 - exp(-k * dt))
    const dampFactor = 1 - Math.exp(-8.5 * delta);
    this.currentExplode = THREE.MathUtils.lerp(
      this.currentExplode,
      this.targetExplode,
      dampFactor,
    );
    this.currentRiskRatio = THREE.MathUtils.lerp(
      this.currentRiskRatio,
      this.targetRiskRatio,
      1 - Math.exp(-4 * delta),
    );

    this.rig.updateExplode(this.currentExplode);
    this.materials.setThreatTint(this.currentRiskRatio, this.hoveredPartId);

    // Smooth camera preset interpolation
    if (this.camGoalPos && this.camGoalTarget) {
      const camAlpha = 1 - Math.exp(-6.5 * delta);
      this.camera.position.lerp(this.camGoalPos, camAlpha);
      this.controls.target.lerp(this.camGoalTarget, camAlpha);
      if (
        this.camera.position.distanceTo(this.camGoalPos) < 0.025 &&
        this.controls.target.distanceTo(this.camGoalTarget) < 0.02
      ) {
        this.camera.position.copy(this.camGoalPos);
        this.controls.target.copy(this.camGoalTarget);
        this.camGoalPos = null;
        this.camGoalTarget = null;
      }
    }

    // Subtle idle ambient drift when in background workspace mode
    if (!this.interactiveEnabled && !this.paused && !this.camGoalPos) {
      _projVec.set(
        Math.cos(elapsed * 0.14) * 7.2,
        4.4 + Math.sin(elapsed * 0.18) * 0.35,
        Math.sin(elapsed * 0.14) * 7.2,
      );
      this.camera.position.lerp(_projVec, 1 - Math.exp(-2 * delta));
      this.camera.lookAt(0, 2.05, 0);
    } else {
      this.controls.update();
    }

    this.rig.updateAnimation(elapsed, delta, this.paused, this.currentRiskRatio);

    if (!this.isContextLost) {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.handleResize);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.controls.removeEventListener('start', this.handleControlsStart);
    this.controls.dispose();

    this.rig.dispose();
    this.materials.dispose();
    this.textures.dispose();
    this.envRenderTarget.dispose();
    this.renderer.dispose();

    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
