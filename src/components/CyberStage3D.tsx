import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Layers,
  Pause,
  Play,
  RotateCcw,
  RefreshCw,
  Shield,
} from 'lucide-react';
import type { HistorySummary, ScanHistoryRecord } from '../types/scanner';
import {
  CyberSecurityEngine,
  isWebGLAvailable,
  type CameraPresetId,
  type HoverInspectionState,
} from '../three/CyberSecurityEngine';
import type { SceneFinishPreset } from '../three/materials';
import type { CorePartMetadata } from '../three/securityCoreModel';

interface CyberStage3DProps {
  records: ScanHistoryRecord[];
  summary: HistorySummary;
  interactiveMode: boolean;
  onInspectRecord: (record: ScanHistoryRecord) => void;
}

const CAMERA_OPTIONS: Array<{ id: CameraPresetId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'core', label: 'Core' },
  { id: 'radar', label: 'Radar' },
  { id: 'low', label: 'Hero' },
];

const FINISH_OPTIONS: Array<{
  id: SceneFinishPreset;
  label: string;
  swatchClass: string;
}> = [
  { id: 'obsidian', label: 'Black', swatchClass: 'bg-neutral-900 border border-neutral-500' },
  { id: 'titanium', label: 'Mono', swatchClass: 'bg-neutral-300' },
  { id: 'emerald', label: 'Matrix', swatchClass: 'bg-emerald-400' },
];

export function CyberStage3D({
  records,
  summary,
  interactiveMode,
  onInspectRecord,
}: CyberStage3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CyberSecurityEngine | null>(null);
  const onInspectRef = useRef(onInspectRecord);
  onInspectRef.current = onInspectRecord;

  const [webglReady] = useState<boolean>(() =>
    typeof window !== 'undefined' ? isWebGLAvailable() : false,
  );
  const [contextLost, setContextLost] = useState(false);

  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [exploded, setExploded] = useState(0);
  const [finish, setFinish] = useState<SceneFinishPreset>('obsidian');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('overview');
  const [autoRotate, setAutoRotate] = useState(true);
  const [paused, setPaused] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<HoverInspectionState | null>(null);
  const [selectedPart, setSelectedPart] = useState<CorePartMetadata | null>(
    null,
  );

  // Initialize Three.js engine once outside React state updates
  useEffect(() => {
    const container = mountRef.current;
    if (!container || !webglReady) return;

    const engine = new CyberSecurityEngine(container, {
      onHoverChange: (hover) => setHoverInfo(hover),
      onSelectPart: (meta) => {
        if (meta.record) {
          onInspectRef.current(meta.record);
        } else {
          setSelectedPart(meta);
        }
      },
      onContextLostChange: (lost) => setContextLost(lost),
    });

    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [webglReady]);

  // Sync interactive mode & OrbitControls
  useEffect(() => {
    engineRef.current?.setInteractiveMode(interactiveMode);
    if (!interactiveMode) {
      setHoverInfo(null);
      setSelectedPart(null);
    }
  }, [interactiveMode]);

  // Sync live Supabase scan records & threat ratio
  useEffect(() => {
    engineRef.current?.syncThreatData(records, summary.averageRiskScore);
  }, [records, summary.averageRiskScore]);

  // Sync dock controls to engine
  useEffect(() => {
    engineRef.current?.setExploded(exploded);
  }, [exploded]);

  useEffect(() => {
    engineRef.current?.setFinish(finish);
  }, [finish]);

  useEffect(() => {
    engineRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  useEffect(() => {
    engineRef.current?.setPaused(paused);
  }, [paused]);

  // Keyboard shortcut 'H' to collapse/expand bottom dock in 3D mode
  useEffect(() => {
    if (!interactiveMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [interactiveMode]);

  const handleSelectCamera = (preset: CameraPresetId) => {
    setCameraPreset(preset);
    engineRef.current?.setCameraPreset(preset);
  };

  const handleReset = () => {
    setExploded(0);
    setCameraPreset('overview');
    setAutoRotate(true);
    setPaused(false);
    setSelectedPart(null);
    engineRef.current?.resetView();
  };

  const tooltipLeft = hoverInfo
    ? Math.min(Math.max(hoverInfo.screenX + 16, 16), window.innerWidth - 310)
    : 0;
  const tooltipTop = hoverInfo
    ? Math.min(Math.max(hoverInfo.screenY - 18, 76), window.innerHeight - 150)
    : 0;

  return (
    <>
      {/* Stable Full-Bleed Pixelated Black WebGL Canvas Container */}
      <div
        ref={mountRef}
        aria-hidden={!interactiveMode}
        className={`fixed inset-0 z-0 h-screen w-screen overflow-hidden bg-black ${
          interactiveMode ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      />

      {/* Graceful Fallback if WebGL unavailable or context lost */}
      {(!webglReady || contextLost) && (
        <div
          aria-hidden={!interactiveMode}
          className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center bg-black bg-[radial-gradient(#262626_1px,transparent_1px)] [background-size:6px_6px]"
        >
          <div className="flex flex-col items-center gap-3 border border-neutral-800 bg-black px-6 py-5 text-center font-mono">
            <Shield className="h-8 w-8 text-neutral-200" aria-hidden="true" />
            <div className="text-sm font-medium text-neutral-200">
              {contextLost
                ? '3D graphics context paused — restoring viewport'
                : 'Interactive 3D backdrop standby'}
            </div>
          </div>
        </div>
      )}

      {/* Interactive 3D Viewport Hover Tooltip (Pure Black & Pixelated DOM Text) */}
      {interactiveMode && hoverInfo && (
        <div
          role="status"
          style={{ left: `${tooltipLeft}px`, top: `${tooltipTop}px` }}
          className="pointer-events-none fixed z-30 w-72 border border-neutral-700 bg-black/95 p-3 font-mono shadow-xl"
        >
          <div className="truncate text-xs font-semibold text-neutral-100">
            {hoverInfo.meta.title}
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-neutral-300">
            {hoverInfo.meta.subtitle}
          </div>
          <div className="mt-1.5 text-[11px] leading-relaxed text-neutral-400">
            {hoverInfo.meta.detail}
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (Black Pixelated Surface) */}
      {interactiveMode && (
        <div
          style={{
            left: '50%',
            transform: dockCollapsed
              ? 'translate(-50%, calc(100% - 34px))'
              : 'translate(-50%, 0)',
          }}
          className="pointer-events-auto fixed bottom-5 z-30 w-[min(940px,94vw)] transition-transform duration-300 ease-out"
        >
          {/* Top-edge Cinema/Zen Drawer Handle */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => setDockCollapsed((prev) => !prev)}
              aria-expanded={!dockCollapsed}
              className="inline-flex items-center gap-1.5 border border-b-0 border-neutral-700 bg-black/95 px-3.5 py-1.5 font-mono text-[11px] font-medium text-neutral-300 transition-colors hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              {dockCollapsed ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5 text-neutral-200" aria-hidden="true" />
                  <span>Show Controls (H)</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5 text-neutral-200" aria-hidden="true" />
                  <span>Hide Controls (H)</span>
                </>
              )}
            </button>
          </div>

          {/* Solid/RGBA Pixel-Grid Control Surface (Zero backdrop-filter over WebGL) */}
          <div className="border border-neutral-700 bg-black/95 bg-[radial-gradient(#1f1f1f_1px,transparent_1px)] [background-size:6px_6px] px-4 py-3 font-mono shadow-2xl">
            {selectedPart && (
              <div className="mb-2.5 flex items-center justify-between gap-4 border-b border-neutral-800 pb-2 text-xs">
                <div className="min-w-0 truncate">
                  <span className="font-semibold text-neutral-100">
                    {selectedPart.title}
                  </span>
                  <span className="mx-2 text-neutral-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-neutral-400">{selectedPart.detail}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPart(null)}
                  className="text-[11px] font-medium text-neutral-200 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5">
              {/* Exploded Assembly Slider */}
              <div className="flex min-w-[190px] flex-1 items-center gap-3">
                <label
                  htmlFor="core-explode-slider"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-300 whitespace-nowrap shrink-0"
                >
                  <Layers className="h-3.5 w-3.5 text-neutral-200" aria-hidden="true" />
                  <span>Explode</span>
                </label>
                <input
                  id="core-explode-slider"
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(exploded * 100)}
                  onChange={(e) => setExploded(Number(e.target.value) / 100)}
                  className="h-1.5 w-full cursor-pointer accent-neutral-200"
                />
                <span className="w-9 text-right font-mono text-xs text-neutral-400 tabular-nums">
                  {Math.round(exploded * 100)}%
                </span>
              </div>

              {/* Material Finish Swatches */}
              <div
                role="group"
                aria-label="Material finish"
                className="flex items-center gap-1.5"
              >
                {FINISH_OPTIONS.map((opt) => {
                  const active = finish === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFinish(opt.id)}
                      className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'border-neutral-300 bg-neutral-900 text-white'
                          : 'border-neutral-800 bg-black text-neutral-400 hover:text-neutral-200'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 ${opt.swatchClass}`}
                        aria-hidden="true"
                      />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Camera Presets */}
              <div
                role="group"
                aria-label="Camera presets"
                className="inline-flex items-center border border-neutral-800 bg-black p-0.5"
              >
                {CAMERA_OPTIONS.map((cam) => {
                  const active = cameraPreset === cam.id;
                  return (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => handleSelectCamera(cam.id)}
                      className={`px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-neutral-200 text-black'
                          : 'text-neutral-400 hover:text-neutral-100'
                      }`}
                    >
                      {cam.label}
                    </button>
                  );
                })}
              </div>

              {/* Playback & Reset */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAutoRotate((prev) => !prev)}
                  aria-pressed={autoRotate}
                  className={`inline-flex items-center gap-1 border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    autoRotate
                      ? 'border-neutral-400 bg-neutral-900 text-white'
                      : 'border-neutral-800 bg-black text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Orbit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaused((prev) => !prev)}
                  aria-label={paused ? 'Resume animation' : 'Pause animation'}
                  className="inline-flex items-center border border-neutral-800 bg-black p-1.5 text-neutral-300 transition-colors hover:bg-neutral-900 cursor-pointer"
                >
                  {paused ? (
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  aria-label="Reset 3D view"
                  className="inline-flex items-center border border-neutral-800 bg-black p-1.5 text-neutral-300 transition-colors hover:bg-neutral-900 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
