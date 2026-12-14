import React, { Component, Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Orbit,
  Pause,
  ShieldAlert,
} from 'lucide-react';
import { CrownIcon } from '../ui/CrownIcon';
import type { CameraPreset } from './LabScanner3D';

const LazyLabScanner3D = lazy(() => import('./LabScanner3D'));

interface LabScannerStageProps {
  completedStages: number;
  activeStage: number;
  stageLabel: string;
  scanPercent: number;
  dataCoverageCount: number;
  failedSources?: string[];
  flagsObservedCount: number;
  scanFinished: boolean;
  onOpenGuide?: () => void;
}

const STAGE_TRACKER_STEPS = [
  { num: 1, label: '01 Identity' },
  { num: 2, label: '02 Contract Safety' },
  { num: 3, label: '03 Liquidity & Holders' },
  { num: 4, label: '04 Market Activity' },
  { num: 5, label: '05 Narrative & Links' },
];

class WebGLErrorBoundary extends Component<
  { onError: () => void; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(): void {
    this.props.onError();
  }

  render(): React.ReactNode {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

function detectEnvironment(): {
  useFlat2D: boolean;
  reason: string;
  isSoftwareGl: boolean;
} {
  if (typeof window === 'undefined') {
    return { useFlat2D: true, reason: 'Static 2D Stage Tracker', isSoftwareGl: true };
  }

  const isMobileWidth = window.matchMedia?.('(max-width: 767px)').matches ?? false;
  const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const isMobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent || '',
  );

  if (isMobileWidth || (isCoarsePointer && isMobileUa)) {
    return {
      useFlat2D: true,
      reason: 'Static 2D stage tracker active (mobile power-saver mode)',
      isSoftwareGl: false,
    };
  }

  const cores = navigator.hardwareConcurrency || 8;
  const mem = (navigator as { deviceMemory?: number }).deviceMemory;
  if (cores <= 2 || (typeof mem === 'number' && mem <= 2)) {
    return {
      useFlat2D: true,
      reason: 'Static 2D stage tracker active (low-memory device detected)',
      isSoftwareGl: false,
    };
  }

  if (!('WebGLRenderingContext' in window)) {
    return {
      useFlat2D: true,
      reason: 'Static 2D stage tracker active (WebGL unavailable)',
      isSoftwareGl: true,
    };
  }

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      return {
        useFlat2D: true,
        reason: 'Static 2D stage tracker active (WebGL context unavailable)',
        isSoftwareGl: true,
      };
    }

    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();

    const software = /SwiftShader|llvmpipe|softpipe|Software|Basic Render|WARP/i.test(gpu);
    return {
      useFlat2D: false,
      reason: '',
      isSoftwareGl: software,
    };
  } catch {
    return {
      useFlat2D: true,
      reason: 'Static 2D stage tracker active (WebGL initialization blocked)',
      isSoftwareGl: true,
    };
  }
}

const Static2DStageTracker: React.FC<{
  completedStages: number;
  activeStage: number;
  reason: string;
}> = ({ completedStages, activeStage, reason }) => {
  const rings = [5, 4, 3, 2, 1];
  return (
    <div className="w-full h-full flex flex-col items-center justify-center relative red-grid-bg p-4 sm:p-6 gap-4">
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center w-full max-w-xl">
        <div className="sm:col-span-5 flex items-center justify-center">
          <div className="relative w-36 h-36 sm:w-44 sm:h-44 flex items-center justify-center">
            {rings.map((stageNum) => {
              const done = stageNum <= completedStages;
              const active = stageNum === activeStage && !done;
              const sizePct = 36 + stageNum * 12;
              return (
                <div
                  key={stageNum}
                  style={{ width: `${sizePct}%`, height: `${sizePct}%` }}
                  className={`absolute rounded-full border-2 ${
                    done
                      ? 'border-white shadow-[0_0_12px_rgba(255,255,255,0.35)]'
                      : active
                        ? 'border-[#E10000] shadow-[0_0_16px_rgba(225,0,0,0.55)]'
                        : 'border-[#2A2A2A]'
                  }`}
                />
              );
            })}
            <div className="relative z-10 w-14 h-14 rounded-full bg-[#161616] border-2 border-[#E10000] flex items-center justify-center shadow-[0_0_20px_rgba(225,0,0,0.45)]">
              <CrownIcon className="w-6 h-6" glow />
            </div>
          </div>
        </div>

        <ol className="sm:col-span-7 space-y-2 w-full" aria-label="5-stage scan tracker">
          {STAGE_TRACKER_STEPS.map((step) => {
            const done = step.num <= completedStages;
            const active = step.num === activeStage && !done;
            return (
              <li
                key={step.num}
                className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs font-mono-handle ${
                  done
                    ? 'bg-[#161616] border-white/40 text-white'
                    : active
                      ? 'bg-[#E10000]/15 border-[#E10000] text-white'
                      : 'bg-[#0E0E0E] border-[#2A2A2A] text-[#B3B3B3]'
                }`}
              >
                <span className="font-heading font-bold">{step.label}</span>
                <span className="inline-flex items-center gap-1">
                  {done ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                      <span className="text-emerald-300">DONE</span>
                    </>
                  ) : active ? (
                    <span className="text-[#FF554A] font-bold">ACTIVE</span>
                  ) : (
                    <span>QUEUED</span>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      <span className="text-xs text-[#B3B3B3] text-center">{reason}</span>
    </div>
  );
};

export const LabScannerStage: React.FC<LabScannerStageProps> = ({
  completedStages,
  activeStage,
  stageLabel,
  scanPercent,
  dataCoverageCount,
  failedSources = [],
  flagsObservedCount,
  scanFinished,
  onOpenGuide,
}) => {
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [presetVersion, setPresetVersion] = useState(0);
  const [turnVersion, setTurnVersion] = useState(0);
  const [turnDirection, setTurnDirection] = useState<-1 | 1>(1);
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [useFallback, setUseFallback] = useState(false);
  const [fallbackReason, setFallbackReason] = useState(
    'Static 2D stage tracker active',
  );
  const [isSoftwareGl, setIsSoftwareGl] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isTabVisible, setIsTabVisible] = useState(
    typeof document !== 'undefined' ? document.visibilityState === 'visible' : true,
  );
  const [isInViewport, setIsInViewport] = useState(true);

  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const env = detectEnvironment();
    setUseFallback(env.useFlat2D);
    setFallbackReason(env.reason || 'Static 2D stage tracker active');
    setIsSoftwareGl(env.isSoftwareGl);

    if (typeof window !== 'undefined' && window.matchMedia) {
      const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      setReducedMotion(motionQuery.matches);
      const onMotionChange = (e: MediaQueryListEvent) => {
        setReducedMotion(e.matches);
      };
      motionQuery.addEventListener('change', onMotionChange);
      return () => motionQuery.removeEventListener('change', onMotionChange);
    }
    return undefined;
  }, []);

  // Pause WebGL rendering when browser tab is hidden
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => {
      setIsTabVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Pause WebGL rendering when the canvas container is scrolled off-screen
  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsInViewport(entry.isIntersecting);
        }
      },
      { threshold: 0.05 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handlePreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    setPresetVersion((v) => v + 1);
  };

  const handleTurn = (dir: -1 | 1) => {
    setTurnDirection(dir);
    setTurnVersion((v) => v + 1);
  };

  const handleWebGLFailure = () => {
    setUseFallback(true);
    setFallbackReason('Static 2D stage tracker active (WebGL context lost or failed)');
  };

  const isPaused = !isTabVisible || !isInViewport;

  return (
    <div className="space-y-4">
      {/* 3D Viewport / Static 2D Stage Tracker Frame */}
      <div
        ref={stageContainerRef}
        className="relative w-full min-h-[340px] sm:h-[400px] lg:h-[430px] rounded-[20px] overflow-hidden border-[1.5px] border-[#2A2A2A] bg-[#050505]"
      >
        {useFallback ? (
          <Static2DStageTracker
            completedStages={completedStages}
            activeStage={activeStage}
            reason={fallbackReason}
          />
        ) : (
          <WebGLErrorBoundary onError={handleWebGLFailure}>
            <Suspense
              fallback={
                <div className="w-full h-full flex items-center justify-center bg-[#050505]">
                  <Static2DStageTracker
                    completedStages={completedStages}
                    activeStage={activeStage}
                    reason="Loading 3D scanner..."
                  />
                </div>
              }
            >
              <LazyLabScanner3D
                completedStages={completedStages}
                activeStage={activeStage}
                cameraPreset={cameraPreset}
                presetVersion={presetVersion}
                turnVersion={turnVersion}
                turnDirection={turnDirection}
                autoOrbit={autoOrbit}
                isPaused={isPaused}
                reducedMotion={reducedMotion}
                isSoftwareGl={isSoftwareGl}
                onWebGLFailure={handleWebGLFailure}
              />
            </Suspense>
          </WebGLErrorBoundary>
        )}

        {/* Top-Left Stage Pill + Top-Right 3D Controls Guide */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
          <div className="bg-[#0E0E0E]/95 border border-[#2A2A2A] rounded-full px-3.5 py-2 flex items-center gap-2">
            <CrownIcon className="w-3.5 h-3.5" glow />
            <span className="font-mono-handle text-xs text-white tabular-nums">
              {completedStages}/5
            </span>
          </div>

          <div className="flex items-center gap-2 pointer-events-auto">
            {!useFallback && reducedMotion && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0E0E0E]/95 border border-[#2A2A2A] text-xs font-mono-handle text-[#D4D4D4]">
                <Pause className="w-3.5 h-3.5 text-[#FF554A]" />
                <span>Rotation paused</span>
              </span>
            )}
            {!useFallback && !reducedMotion && (
              <span className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-full bg-black/75 border border-white/15 text-xs font-mono-handle text-[#D4D4D4]">
                Drag 360° · Scroll to zoom
              </span>
            )}
            {onOpenGuide && (
              <button
                type="button"
                onClick={onOpenGuide}
                aria-label="Open 3D and App Navigation Guide"
                className="min-h-[44px] px-3 rounded-full bg-[#0E0E0E]/95 border border-[#2A2A2A] hover:border-[#E10000] text-xs font-heading font-bold text-white flex items-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
              >
                <Compass className="w-3.5 h-3.5 text-[#FF554A]" />
                <span>3D Guide</span>
              </button>
            )}
          </div>
        </div>

        {/* 3D Directional Camera Controls Dock */}
        {!useFallback && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-[#0E0E0E]/95 border-[1.5px] border-[#2A2A2A] rounded-full px-2 py-1.5 flex items-center gap-1 max-w-[calc(100%-16px)] overflow-x-auto">
            <button
              type="button"
              onClick={() => handleTurn(-1)}
              aria-label="Rotate 3D view left"
              title="Rotate Left 45°"
              className="min-h-[44px] min-w-[44px] rounded-full bg-[#161616] text-[#D4D4D4] hover:text-white border border-[#2A2A2A] flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {(['overview', 'core', 'top'] as const).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handlePreset(preset)}
                className={`min-h-[44px] px-3 rounded-full text-xs font-heading font-bold capitalize whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A] ${
                  cameraPreset === preset
                    ? 'bg-white text-[#050505]'
                    : 'bg-[#161616] text-[#B3B3B3] hover:text-white border border-[#2A2A2A]'
                }`}
              >
                {preset}
              </button>
            ))}

            <button
              type="button"
              onClick={() => handleTurn(1)}
              aria-label="Rotate 3D view right"
              title="Rotate Right 45°"
              className="min-h-[44px] min-w-[44px] rounded-full bg-[#161616] text-[#D4D4D4] hover:text-white border border-[#2A2A2A] flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={reducedMotion}
              onClick={() => setAutoOrbit((prev) => !prev)}
              aria-pressed={autoOrbit && !reducedMotion}
              title={reducedMotion ? 'Paused by prefers-reduced-motion' : 'Toggle auto-orbit'}
              className={`min-h-[44px] px-3 rounded-full text-xs font-heading font-bold whitespace-nowrap flex items-center gap-1.5 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A] ${
                autoOrbit && !reducedMotion
                  ? 'bg-[#E10000] text-white'
                  : 'bg-[#161616] text-[#B3B3B3] hover:text-white border border-[#2A2A2A]'
              }`}
            >
              <Orbit className="w-3.5 h-3.5" />
              <span>{reducedMotion ? 'Paused' : 'Orbit'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Beveled 3D-Style Glass Progress Tube + Coverage & Flags */}
      <div
        className="clay-card p-4 sm:p-5 space-y-3"
        aria-live="polite"
        aria-atomic="true"
      >
        <div className="flex items-center justify-between gap-3">
          <span className="font-heading font-bold text-sm text-white truncate">
            {stageLabel}
          </span>
          <span className="font-mono-handle text-sm font-bold text-[#FF554A] tabular-nums shrink-0">
            {Math.round(scanPercent)}%
          </span>
        </div>

        {/* Beveled Glass Tube */}
        <div
          role="progressbar"
          aria-valuenow={Math.round(scanPercent)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Scan completion percentage"
          className="h-4 w-full rounded-full bg-[#050505] border border-[#2A2A2A] p-0.5 shadow-[inset_0_2px_4px_rgba(0,0,0,0.85),inset_0_-1px_0_rgba(255,255,255,0.08)] overflow-hidden"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#990000] via-[#E10000] to-[#FF2A1F] shadow-[0_0_16px_rgba(225,0,0,0.65)] transition-all duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
            style={{ width: `${Math.max(4, Math.min(100, scanPercent))}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <span className="text-[#B3B3B3]">
            Scan completion progress (informational telemetry)
          </span>
          {(scanFinished || failedSources.length > 0) && (
            <div className="flex flex-wrap items-center gap-2 font-mono-handle">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs ${
                  failedSources.length > 0 || dataCoverageCount < 5
                    ? 'bg-[#E10000]/15 border-[#E10000]/60 text-[#FF554A]'
                    : 'bg-[#161616] border-[#2A2A2A] text-white'
                }`}
              >
                <span>Data Coverage:</span>
                <strong>{dataCoverageCount}/5 sources</strong>
              </span>
              {scanFinished && (
                <span className="text-white flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#161616] border border-[#2A2A2A] text-xs">
                  <ShieldAlert className="w-3.5 h-3.5 text-[#FF554A]" />
                  Flags Observed: <strong className="text-[#FF554A]">{flagsObservedCount}</strong>
                </span>
              )}
            </div>
          )}
        </div>

        {failedSources.length > 0 && (
          <div
            role="status"
            className="rounded-[12px] bg-[#050505] border border-[#E10000]/45 px-3 py-2 text-xs font-mono-handle text-[#D4D4D4] flex flex-wrap items-center gap-x-2 gap-y-1"
          >
            <span className="text-[#FF554A] font-bold">Failed source(s):</span>
            <span>{failedSources.join(' · ')}</span>
          </div>
        )}
      </div>
    </div>
  );
};
