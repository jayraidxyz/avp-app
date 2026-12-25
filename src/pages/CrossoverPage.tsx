import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type PanInfo,
} from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  ChevronLeft,
  ChevronRight,
  Compass,
  MoveHorizontal,
  Play,
  RotateCcw,
  Sparkles,
  Terminal,
  Wand2,
  X,
} from 'lucide-react';
import { CrownIcon } from '../components/ui/CrownIcon';
import { CrossoverScene } from '../components/CrossoverScene';
import { EnvironmentQuickSwitcher } from '../components/EnvironmentQuickSwitcher';
import { PWAInstallButton } from '../components/PWAInstallButton';
import type { AvpHubTab, CrossoverSide } from '../types';

export interface CrossoverPageProps {
  onSelectTab: (tab: AvpHubTab) => void;
  onOpenWizard: () => void;
  onOpenToxicology: (targetRoute?: 'lab' | 'archive') => void;
  showTopBar?: boolean;
  onOpenGuide?: () => void;
  onEnterAvp?: () => void;
}

const CARD_SPRING = {
  type: 'spring' as const,
  stiffness: 240,
  damping: 26,
};

const TICKER_ITEMS = [
  'Toxicology Archive',
  'Evidence over hype',
  'Avp100x.ai',
  'Playbooks',
  'Prompt Lab',
  '3-Step Filter',
  'Claude Agent Hub',
];

const TOX_STEPS = [
  { num: '01', label: '3-Step Filter', detail: 'Incentives, load, real usage' },
  { num: '02', label: 'Vault Archive', detail: 'Clean teardowns & red-flag logs' },
  { num: '03', label: 'Diagnostic Lab', detail: '5-stage live token screening' },
];

const SWIPE_HINT_KEY = 'crossover_swipe_hint_seen_v1';

export const CrossoverPage: React.FC<CrossoverPageProps> = ({
  onSelectTab,
  onOpenWizard,
  onOpenToxicology,
  showTopBar = false,
  onOpenGuide,
  onEnterAvp,
}) => {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [activeSide, setActiveSide] = useState<CrossoverSide>('toxicology');
  const [flashState, setFlashState] = useState<{ side: CrossoverSide; key: number } | null>(null);
  const [flashNonce, setFlashNonce] = useState(0);
  const [showSwipeHint, setShowSwipeHint] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(SWIPE_HINT_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [isDesktopWidth, setIsDesktopWidth] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true,
  );
  const [previewPhase, setPreviewPhase] = useState<'idle' | 'peek' | 'rebound'>('idle');
  const [previewRunNonce, setPreviewRunNonce] = useState(0);
  const [pressedKey, setPressedKey] = useState<'left' | 'right' | null>(null);
  const previewTimersRef = useRef<number[]>([]);

  const cancelPreview = useCallback(() => {
    for (const id of previewTimersRef.current) {
      window.clearTimeout(id);
    }
    previewTimersRef.current = [];
    setPreviewPhase('idle');
  }, []);

  const triggerSwipePreview = useCallback(() => {
    if (prefersReducedMotion) return;
    cancelPreview();
    setPreviewRunNonce((n) => n + 1);
    const tPeek = window.setTimeout(() => setPreviewPhase('peek'), 60);
    const tRebound = window.setTimeout(() => setPreviewPhase('rebound'), 880);
    const tEnd = window.setTimeout(() => setPreviewPhase('idle'), 1320);
    previewTimersRef.current = [tPeek, tRebound, tEnd];
  }, [prefersReducedMotion, cancelPreview]);

  // Play the swipe preview automatically shortly after opening Crossover
  useEffect(() => {
    if (prefersReducedMotion) return;
    const startTimer = window.setTimeout(() => {
      triggerSwipePreview();
    }, 480);
    return () => {
      window.clearTimeout(startTimer);
      cancelPreview();
    };
  }, [prefersReducedMotion, triggerSwipePreview, cancelPreview]);

  const dismissSwipeHint = useCallback(() => {
    setShowSwipeHint(false);
    try {
      window.localStorage.setItem(SWIPE_HINT_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const replaySwipeHint = useCallback(() => {
    setShowSwipeHint(true);
    try {
      window.localStorage.removeItem(SWIPE_HINT_KEY);
    } catch {
      // Ignore storage errors
    }
    // Reset to Toxicology briefly if needed or peek toward the opposite card
    triggerSwipePreview();
  }, [triggerSwipePreview]);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 640px)');
    const update = () => setIsDesktopWidth(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const switchSide = useCallback(
    (nextSide: CrossoverSide) => {
      cancelPreview();
      dismissSwipeHint();
      setActiveSide((prev) => {
        if (prev === nextSide) return prev;
        setFlashNonce((n) => n + 1);
        if (!prefersReducedMotion) {
          setFlashState({ side: nextSide, key: Date.now() });
        }
        return nextSide;
      });
    },
    [prefersReducedMotion, dismissSwipeHint, cancelPreview],
  );

  // Clear radial flash overlay cleanly after fade duration
  useEffect(() => {
    if (!flashState) return;
    const timer = window.setTimeout(() => setFlashState(null), 740);
    return () => window.clearTimeout(timer);
  }, [flashState]);

  // Reset tactile arrow-key highlight
  useEffect(() => {
    if (!pressedKey) return;
    const timer = window.setTimeout(() => setPressedKey(null), 260);
    return () => window.clearTimeout(timer);
  }, [pressedKey]);

  // Arrow-key slide navigation
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        setPressedKey('right');
        switchSide('avp');
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setPressedKey('left');
        switchSide('toxicology');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [switchSide]);

  const handleStageDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x < -80) {
      switchSide('avp');
    } else if (info.offset.x > 80) {
      switchSide('toxicology');
    }
  };

  const handleCardKeyDown = (side: CrossoverSide, event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      switchSide(side);
    }
  };

  const sideSpread = isDesktopWidth ? 255 : 54;
  const activeTransition = prefersReducedMotion ? { duration: 0 } : CARD_SPRING;
  const isToxActive = activeSide === 'toxicology';
  const isAvpActive = activeSide === 'avp';
  const isPeeking = previewPhase === 'peek';
  const isRebounding = previewPhase === 'rebound';
  const isPreviewActive = previewPhase !== 'idle';

  // Preview peek direction pulls the inactive card briefly forward to reveal it
  const peekDir = isToxActive ? -1 : 1; // -1 nudges deck left to peek right (AVP) card
  const activePeekX = isPeeking
    ? peekDir * (isDesktopWidth ? 86 : 34)
    : isRebounding
      ? -peekDir * (isDesktopWidth ? 18 : 8)
      : 0;
  const inactivePeekShift = isPeeking
    ? peekDir * (isDesktopWidth ? 96 : 18)
    : isRebounding
      ? -peekDir * (isDesktopWidth ? 16 : 4)
      : 0;

  const stageContent = (
    <section
      aria-labelledby="crossover-heading"
      className={`relative w-full ${
        showTopBar ? 'flex-1 min-h-[calc(100vh-4rem)]' : 'min-h-[calc(100vh-4rem)]'
      } bg-[#050507] text-white overflow-hidden flex flex-col justify-between`}
    >
      {/* Shared Atmospheric Background Wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 20% 42%, rgba(230,43,43,0.14), transparent 48%), radial-gradient(circle at 80% 42%, rgba(224,108,71,0.14), transparent 48%)',
        }}
      />

      {/* Three.js Backdrop */}
      <CrossoverScene
        activeSide={activeSide}
        flashNonce={flashNonce}
        reducedMotion={prefersReducedMotion}
      />

      {/* Full-Screen Radial Switch Flash */}
      <AnimatePresence>
        {!prefersReducedMotion && flashState && (
          <motion.div
            key={flashState.key}
            aria-hidden="true"
            initial={{ opacity: 0.48 }}
            animate={{ opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7, ease: 'easeOut' }}
            className="pointer-events-none fixed inset-0 z-30"
            style={{
              background:
                flashState.side === 'avp'
                  ? 'radial-gradient(circle at 50% 48%, rgba(224,108,71,0.45), rgba(224,108,71,0.08) 45%, transparent 72%)'
                  : 'radial-gradient(circle at 50% 48%, rgba(230,43,43,0.45), rgba(230,43,43,0.08) 45%, transparent 72%)',
            }}
          />
        )}
      </AnimatePresence>

      {/* Main Content Stack */}
      <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-7 sm:pt-10 pb-4 flex-1 flex flex-col items-center justify-center">
        {/* Header */}
        <header className="text-center max-w-2xl mx-auto space-y-2.5 mb-4 sm:mb-6">
          <p className="font-mono-handle text-xs uppercase tracking-[0.2em] text-[#D4D4D8]">
            Crossover · Two archives, one signal
          </p>
          <h1
            id="crossover-heading"
            className="font-heading font-bold text-3xl sm:text-5xl leading-[1.08] tracking-tight text-white [text-wrap:balance]"
          >
            Evidence on the left.{' '}
            <span className="text-[#E06C47]">Agents on the right.</span>
          </h1>
        </header>

        {/* 3D Perspective Card Stage */}
        <div className="w-full overflow-hidden">
          <motion.div
            drag="x"
            dragSnapToOrigin
            dragElastic={0.18}
            onDragStart={cancelPreview}
            onDragEnd={handleStageDragEnd}
            style={{ perspective: 1400 }}
            className="relative w-full h-[560px] sm:h-[580px] flex items-center justify-center touch-pan-y cursor-grab active:cursor-grabbing"
          >
            {/* LEFT CARD — TOXICOLOGY ARCHIVE (#E62B2B) */}
            <motion.div
              role="button"
              tabIndex={0}
              aria-pressed={isToxActive}
              aria-label="Toxicology Archive card"
              onClick={() => {
                if (!isToxActive) switchSide('toxicology');
              }}
              onKeyDown={(e) => handleCardKeyDown('toxicology', e)}
              initial={false}
              animate={{
                x: isToxActive ? activePeekX : -sideSpread + inactivePeekShift,
                scale: isToxActive
                  ? isPeeking
                    ? 0.96
                    : 1
                  : isPeeking
                    ? 0.92
                    : 0.86,
                rotateY: isToxActive
                  ? isPeeking
                    ? 6 * -peekDir
                    : 0
                  : isPeeking
                    ? 8
                    : 16,
                opacity: isToxActive
                  ? isPeeking
                    ? 0.92
                    : 1
                  : isPeeking
                    ? 0.82
                    : 0.45,
                zIndex: isToxActive ? 20 : 10,
              }}
              transition={activeTransition}
              style={{ transformStyle: 'preserve-3d' }}
              className={`absolute w-[min(88vw,500px)] rounded-[28px] bg-black/70 backdrop-blur-xl border p-6 sm:p-7 flex flex-col justify-between min-h-[470px] sm:min-h-[485px] select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E62B2B] ${
                isToxActive
                  ? 'border-[#E62B2B]/40 shadow-[0_0_54px_rgba(230,43,43,0.22)] cursor-default'
                  : isPeeking
                    ? 'border-[#E62B2B]/75 shadow-[0_0_46px_rgba(230,43,43,0.32)] cursor-pointer'
                    : 'border-[#E62B2B]/40 shadow-[0_18px_40px_rgba(0,0,0,0.65)] cursor-pointer'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-mono-handle font-semibold uppercase tracking-[0.16em] text-[#E62B2B]">
                    <CrownIcon className="w-4 h-4 shrink-0" glow />
                    <span>WEB3 RESEARCH ARCHIVE</span>
                  </div>
                  <span className="font-mono-handle text-xs text-[#D4D4D8]">LEFT · RED</span>
                </div>

                <h2 className="font-heading font-bold text-2xl sm:text-3xl tracking-tight text-white">
                  Toxicology Archive
                </h2>

                <p className="text-sm sm:text-base text-[#D4D4D8] leading-relaxed">
                  Clean Web3 checklists, archived breakdowns, and evidence over hype. Filter incentives, load, and real usage before deploying capital.
                </p>

                <div
                  className={`flex flex-wrap items-center gap-3 pt-1 ${
                    !isToxActive ? 'pointer-events-none' : ''
                  }`}
                >
                  <button
                    type="button"
                    tabIndex={isToxActive ? 0 : -1}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenToxicology('lab');
                    }}
                    className="min-h-[44px] px-5 rounded-full bg-[#E62B2B] hover:bg-[#ff3b3b] text-white font-heading font-bold text-sm inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Watch Breakdown</span>
                  </button>

                  <button
                    type="button"
                    tabIndex={isToxActive ? 0 : -1}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenToxicology('archive');
                    }}
                    className="min-h-[44px] px-5 rounded-full bg-transparent border border-[#E62B2B]/60 hover:border-[#E62B2B] hover:bg-[#E62B2B]/10 text-white font-heading font-bold text-sm inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E62B2B]"
                  >
                    <span>Explore Vault</span>
                  </button>
                </div>
              </div>

              {/* Numbered 3-Step Footer */}
              <ul className="mt-6 pt-4 border-t border-white/10 space-y-2">
                {TOX_STEPS.map((item) => (
                  <li
                    key={item.num}
                    className="flex items-baseline justify-between gap-2 text-xs font-mono-handle"
                  >
                    <span className="text-[#E62B2B] font-semibold whitespace-nowrap">
                      {item.num} · {item.label}
                    </span>
                    <span className="text-[#B3B3B3] text-right truncate">{item.detail}</span>
                  </li>
                ))}
              </ul>
            </motion.div>

            {/* RIGHT CARD — AVP100X.AI (#E06C47) */}
            <motion.div
              role="button"
              tabIndex={0}
              aria-pressed={isAvpActive}
              aria-label="Avp100x.ai card"
              onClick={() => {
                if (!isAvpActive) switchSide('avp');
              }}
              onKeyDown={(e) => handleCardKeyDown('avp', e)}
              initial={false}
              animate={{
                x: isAvpActive ? activePeekX : sideSpread + inactivePeekShift,
                scale: isAvpActive
                  ? isPeeking
                    ? 0.96
                    : 1
                  : isPeeking
                    ? 0.92
                    : 0.86,
                rotateY: isAvpActive
                  ? isPeeking
                    ? 6 * -peekDir
                    : 0
                  : isPeeking
                    ? -8
                    : -16,
                opacity: isAvpActive
                  ? isPeeking
                    ? 0.92
                    : 1
                  : isPeeking
                    ? 0.82
                    : 0.45,
                zIndex: isAvpActive ? 20 : 10,
              }}
              transition={activeTransition}
              style={{ transformStyle: 'preserve-3d' }}
              className={`absolute w-[min(88vw,500px)] rounded-[28px] bg-black/70 backdrop-blur-xl border p-6 sm:p-7 flex flex-col justify-between min-h-[470px] sm:min-h-[485px] select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47] ${
                isAvpActive
                  ? 'border-[#E06C47]/40 shadow-[0_0_54px_rgba(224,108,71,0.22)] cursor-default'
                  : isPeeking
                    ? 'border-[#E06C47]/75 shadow-[0_0_46px_rgba(224,108,71,0.32)] cursor-pointer'
                    : 'border-[#E06C47]/40 shadow-[0_18px_40px_rgba(0,0,0,0.65)] cursor-pointer'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-handle text-xs font-semibold uppercase tracking-[0.16em] text-[#E06C47]">
                    CLAUDE AGENT HUB
                  </span>
                  <span className="font-mono-handle text-xs text-[#D4D4D8]">RIGHT · ORANGE</span>
                </div>

                <h2 className="font-jakarta font-bold text-2xl sm:text-3xl tracking-tight text-white">
                  Avp100x<span className="text-[#E06C47]">.ai</span>
                </h2>

                <p className="text-sm sm:text-base text-[#D4D4D8] leading-relaxed">
                  Calm playbooks, rapid prompt testing, and guided workspace setup designed to keep multi-step agent execution predictable.
                </p>

                {/* 2x2 Action Grid */}
                <div
                  className={`grid grid-cols-2 gap-2.5 pt-1 ${
                    !isAvpActive ? 'pointer-events-none' : ''
                  }`}
                >
                  <button
                    type="button"
                    tabIndex={isAvpActive ? 0 : -1}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTab('playbooks');
                    }}
                    className="min-h-[46px] px-3.5 rounded-2xl bg-[#0A0A0B]/90 border border-white/15 hover:border-[#E06C47]/60 text-sm font-medium text-white inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                  >
                    <BookMarked className="w-4 h-4 text-[#E06C47] shrink-0" />
                    <span>Playbooks</span>
                  </button>

                  <button
                    type="button"
                    tabIndex={isAvpActive ? 0 : -1}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTab('prompt-lab');
                    }}
                    className="min-h-[46px] px-3.5 rounded-2xl bg-[#0A0A0B]/90 border border-white/15 hover:border-[#E06C47]/60 text-sm font-medium text-white inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                  >
                    <Terminal className="w-4 h-4 text-[#E06C47] shrink-0" />
                    <span>Prompt Lab</span>
                  </button>

                  <button
                    type="button"
                    tabIndex={isAvpActive ? 0 : -1}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenWizard();
                    }}
                    className="min-h-[46px] px-3.5 rounded-2xl bg-[#E06C47] hover:bg-[#ea7d5a] text-[#0A0A0B] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <Wand2 className="w-4 h-4 shrink-0" />
                    <span>Set up my AI</span>
                  </button>

                  <button
                    type="button"
                    tabIndex={isAvpActive ? 0 : -1}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTab('whats-new');
                    }}
                    className="min-h-[46px] px-3.5 rounded-2xl bg-[#0A0A0B]/90 border border-white/15 hover:border-[#E06C47]/60 text-sm font-medium text-white inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                  >
                    <Sparkles className="w-4 h-4 text-[#E06C47] shrink-0" />
                    <span>What&apos;s New</span>
                  </button>
                </div>
              </div>

              {/* Mono Footer */}
              <div className="mt-6 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 font-mono-handle text-xs text-[#B3B3B3]">
                <span>PLAYBOOKS · PROMPT LAB · WIZARD</span>
                <span className="text-[#E06C47]">AGENT OS</span>
              </div>
            </motion.div>

            {/* Subtle Desktop Edge Navigation Affordances */}
            <motion.button
              type="button"
              onClick={() => switchSide('toxicology')}
              disabled={isToxActive}
              aria-label="Show Toxicology Archive card"
              animate={
                !prefersReducedMotion && !isToxActive
                  ? { x: [0, -4, 0], opacity: [0.65, 1, 0.65] }
                  : { x: 0, opacity: isToxActive ? 0.18 : 0.85 }
              }
              transition={
                !prefersReducedMotion && !isToxActive
                  ? { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }
                  : { duration: 0.2 }
              }
              className="hidden sm:flex absolute left-2 lg:left-4 z-30 w-11 h-11 rounded-full items-center justify-center bg-black/65 border border-[#E62B2B]/40 hover:border-[#E62B2B] hover:bg-[#E62B2B]/20 text-white backdrop-blur-md transition-colors disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E62B2B]"
            >
              <ChevronLeft className="w-5 h-5 text-[#FF554A]" />
            </motion.button>

            <motion.button
              type="button"
              onClick={() => switchSide('avp')}
              disabled={isAvpActive}
              aria-label="Show Avp100x.ai card"
              animate={
                !prefersReducedMotion && !isAvpActive
                  ? { x: [0, 4, 0], opacity: [0.65, 1, 0.65] }
                  : { x: 0, opacity: isAvpActive ? 0.18 : 0.85 }
              }
              transition={
                !prefersReducedMotion && !isAvpActive
                  ? { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }
                  : { duration: 0.2 }
              }
              className="hidden sm:flex absolute right-2 lg:right-4 z-30 w-11 h-11 rounded-full items-center justify-center bg-black/65 border border-[#E06C47]/40 hover:border-[#E06C47] hover:bg-[#E06C47]/20 text-white backdrop-blur-md transition-colors disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
            >
              <ChevronRight className="w-5 h-5 text-[#E06C47]" />
            </motion.button>

            {/* One-Shot Swipe Gesture Preview Beacon */}
            <AnimatePresence>
              {!prefersReducedMotion && isPreviewActive && (
                <motion.div
                  key={`swipe-beacon-${previewRunNonce}`}
                  aria-hidden="true"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: isPeeking ? 1 : 0, y: isPeeking ? 0 : 4 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.25, ease: 'easeOut' }}
                  className="pointer-events-none absolute inset-x-0 bottom-2 z-30 flex flex-col items-center gap-1.5"
                >
                  <div className="relative h-11 w-44 rounded-full bg-black/70 border border-white/20 backdrop-blur-md shadow-[0_10px_30px_rgba(0,0,0,0.7)] flex items-center justify-center overflow-hidden">
                    <motion.span
                      initial={{ x: peekDir * -44, opacity: 0.2, scaleX: 0.4 }}
                      animate={{
                        x: isPeeking ? peekDir * 20 : 0,
                        opacity: isPeeking ? 0.85 : 0,
                        scaleX: isPeeking ? 1 : 0.4,
                      }}
                      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                      className={`h-1 w-20 rounded-full ${
                        peekDir < 0
                          ? 'bg-gradient-to-l from-[#E06C47]/10 to-[#E06C47]'
                          : 'bg-gradient-to-r from-[#E62B2B]/10 to-[#E62B2B]'
                      }`}
                    />
                    <motion.span
                      initial={{ x: peekDir * -52, scale: 0.9 }}
                      animate={{
                        x: isPeeking ? peekDir * 52 : isRebounding ? -peekDir * 10 : 0,
                        scale: isPeeking ? 1.04 : 0.92,
                      }}
                      transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
                      className={`absolute w-8 h-8 rounded-full flex items-center justify-center border shadow-lg ${
                        peekDir < 0
                          ? 'bg-[#E06C47]/95 border-white/40 text-[#0A0A0B] shadow-[0_0_20px_rgba(224,108,71,0.65)]'
                          : 'bg-[#E62B2B]/95 border-white/40 text-white shadow-[0_0_20px_rgba(230,43,43,0.65)]'
                      }`}
                    >
                      {peekDir < 0 ? (
                        <ArrowLeft className="w-4 h-4" />
                      ) : (
                        <ArrowRight className="w-4 h-4" />
                      )}
                    </motion.span>
                  </div>
                  <span className="font-mono-handle text-[10px] tracking-[0.08em] uppercase text-[#E4E4E7] bg-black/70 border border-white/15 px-2.5 py-0.5 rounded-full backdrop-blur-md">
                    {peekDir < 0 ? 'Swipe left or press →' : 'Swipe right or press ←'}
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>

        {/* Controls Row: Pill Toggle + Hint */}
        <div className="mt-3 sm:mt-4 flex flex-col items-center gap-3 px-2">

          <div
            role="group"
            aria-label="Switch Crossover active system"
            className="relative inline-flex items-center rounded-full bg-black/75 border border-white/15 p-1 backdrop-blur-md"
          >
            <button
              type="button"
              onClick={() => switchSide('toxicology')}
              aria-pressed={isToxActive}
              className={`relative z-10 min-h-[44px] px-4 sm:px-5 rounded-full text-xs sm:text-sm font-heading font-bold inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E62B2B] ${
                isToxActive ? 'text-white' : 'text-[#B3B3B3] hover:text-white'
              }`}
            >
              {isToxActive && (
                <motion.span
                  layoutId="crossover-active-pill"
                  transition={activeTransition}
                  className="absolute inset-0 rounded-full bg-[#E62B2B] -z-10"
                />
              )}
              <span>Toxicology</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => switchSide('avp')}
              aria-pressed={isAvpActive}
              className={`relative z-10 min-h-[44px] px-4 sm:px-5 rounded-full text-xs sm:text-sm font-jakarta font-semibold inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47] ${
                isAvpActive ? 'text-[#0A0A0B]' : 'text-[#B3B3B3] hover:text-white'
              }`}
            >
              {isAvpActive && (
                <motion.span
                  layoutId="crossover-active-pill"
                  transition={activeTransition}
                  className="absolute inset-0 rounded-full bg-[#E06C47] -z-10"
                />
              )}
              <span>AVP100x</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="font-mono-handle text-xs text-[#B3B3B3] text-center flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5">
            <span className="inline-flex items-center gap-1">
              <MoveHorizontal className="w-3.5 h-3.5 text-[#E06C47]" aria-hidden="true" />
              <span>Swipe or drag cards</span>
            </span>
            <span aria-hidden="true" className="text-[#52525B]">·</span>
            <span className="inline-flex items-center gap-1">
              <kbd
                className={`inline-flex items-center justify-center min-w-[22px] h-[20px] px-1 rounded border text-[11px] leading-none transition-colors ${
                  pressedKey === 'left'
                    ? 'bg-[#E62B2B] border-[#FF554A] text-white'
                    : 'bg-white/10 border-white/20 text-white'
                }`}
              >
                ←
              </kbd>
              <kbd
                className={`inline-flex items-center justify-center min-w-[22px] h-[20px] px-1 rounded border text-[11px] leading-none transition-colors ${
                  pressedKey === 'right'
                    ? 'bg-[#E06C47] border-[#F5B099] text-[#0A0A0B]'
                    : 'bg-white/10 border-white/20 text-white'
                }`}
              >
                →
              </kbd>
              <span>keys</span>
            </span>
            <span aria-hidden="true" className="text-[#52525B]">·</span>
            <span>tap dimmed card</span>
            {!showSwipeHint && (
              <>
                <span aria-hidden="true" className="text-[#52525B]">·</span>
                <button
                  type="button"
                  onClick={replaySwipeHint}
                  aria-label="Replay intro tip"
                  className="inline-flex items-center gap-1 text-[#E06C47] hover:text-white underline-offset-2 hover:underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47] rounded"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>Intro tip</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Endless Ticker */}
      <div
        aria-label="Crossover capabilities ticker"
        className="relative z-10 w-full border-t border-white/10 bg-black/75 backdrop-blur-md py-3 overflow-hidden"
      >
        {prefersReducedMotion ? (
          <div className="max-w-6xl mx-auto px-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-mono-handle text-xs text-[#D4D4D8]">
            {TICKER_ITEMS.map((item, idx) => (
              <React.Fragment key={item}>
                <span>{item}</span>
                {idx < TICKER_ITEMS.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={idx % 2 === 0 ? 'text-[#E62B2B]' : 'text-[#E06C47]'}
                  >
                    ◆
                  </span>
                )}
              </React.Fragment>
            ))}
          </div>
        ) : (
          <div className="crossover-marquee-track font-mono-handle text-xs text-[#D4D4D8]">
            {[0, 1].map((dup) => (
              <div key={dup} className="flex items-center gap-5 pr-5 shrink-0">
                {TICKER_ITEMS.map((item, idx) => (
                  <React.Fragment key={`${dup}-${item}`}>
                    <span className="whitespace-nowrap">{item}</span>
                    <span
                      aria-hidden="true"
                      className={idx % 2 === 0 ? 'text-[#E62B2B]' : 'text-[#E06C47]'}
                    >
                      ◆
                    </span>
                  </React.Fragment>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Floating Introduction Guide Overlay (never shifts stage layout) */}
      <AnimatePresence>
        {showSwipeHint && (
          <div className="pointer-events-none fixed z-40 left-3 right-3 top-[4.75rem] sm:top-auto sm:left-auto sm:right-6 sm:bottom-16 flex justify-center sm:justify-end">
            <motion.aside
              role="status"
              aria-live="polite"
              aria-label="Introduction swipe guide"
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.96 }}
              transition={prefersReducedMotion ? { duration: 0.15 } : { duration: 0.25, ease: 'easeOut' }}
              className="pointer-events-auto w-full max-w-[340px] rounded-2xl bg-[#0B0B0F]/92 border border-white/20 hover:border-white/35 hover:-translate-y-0.5 backdrop-blur-xl p-3.5 shadow-[0_18px_48px_rgba(0,0,0,0.72),0_0_28px_rgba(224,108,71,0.14)] transition-[border-color,transform,box-shadow]"
            >
              <div className="flex items-start gap-3">
                <motion.span
                  aria-hidden="true"
                  animate={prefersReducedMotion ? undefined : { x: [-5, 5, -5] }}
                  transition={
                    prefersReducedMotion
                      ? undefined
                      : { duration: 1.8, repeat: Infinity, ease: 'easeInOut' }
                  }
                  className="shrink-0 mt-0.5 w-9 h-9 rounded-full bg-gradient-to-r from-[#E62B2B]/30 to-[#E06C47]/30 border border-white/15 flex items-center justify-center text-white"
                >
                  <MoveHorizontal className="w-4 h-4" />
                </motion.span>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-handle text-[11px] uppercase tracking-[0.14em] text-[#E06C47]">
                      Intro Guide
                    </span>
                    <button
                      type="button"
                      onClick={dismissSwipeHint}
                      aria-label="Dismiss introduction guide"
                      className="-mr-1 -mt-1 min-h-[32px] min-w-[32px] rounded-full hover:bg-white/10 flex items-center justify-center text-[#B3B3B3] hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs font-jakarta font-semibold text-white leading-snug">
                    Swipe to switch between Toxicology &amp; AVP100x
                  </p>
                  <p className="text-[11px] text-[#D4D4D8] leading-snug">
                    Drag left/right, tap the dimmed card, or use{' '}
                    <span className="inline-flex items-center gap-0.5 whitespace-nowrap align-middle">
                      <motion.kbd
                        animate={
                          prefersReducedMotion
                            ? undefined
                            : { borderColor: ['rgba(255,255,255,0.2)', 'rgba(230,43,43,0.9)', 'rgba(255,255,255,0.2)'] }
                        }
                        transition={
                          prefersReducedMotion
                            ? undefined
                            : { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }
                        }
                        className="inline-flex items-center justify-center min-w-[20px] h-[18px] px-1 rounded bg-white/10 border border-white/20 font-mono-handle text-[10px] text-white"
                      >
                        ←
                      </motion.kbd>
                      <motion.kbd
                        animate={
                          prefersReducedMotion
                            ? undefined
                            : { borderColor: ['rgba(255,255,255,0.2)', 'rgba(224,108,71,0.95)', 'rgba(255,255,255,0.2)'] }
                        }
                        transition={
                          prefersReducedMotion
                            ? undefined
                            : { duration: 2.2, delay: 1.1, repeat: Infinity, ease: 'easeInOut' }
                        }
                        className="inline-flex items-center justify-center min-w-[20px] h-[18px] px-1 rounded bg-white/10 border border-white/20 font-mono-handle text-[10px] text-white"
                      >
                        →
                      </motion.kbd>{' '}
                      <span>keys.</span>
                    </span>
                  </p>
                  <div className="flex items-center gap-2 pt-1.5">
                    {onOpenGuide && (
                      <button
                        type="button"
                        onClick={() => {
                          dismissSwipeHint();
                          onOpenGuide();
                        }}
                        className="min-h-[34px] px-3 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                      >
                        <Compass className="w-3.5 h-3.5 text-[#E06C47]" />
                        <span>Full Guide</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={dismissSwipeHint}
                      className="min-h-[34px] px-3 rounded-full bg-[#E06C47] hover:bg-[#ea7d5a] text-[11px] font-jakarta font-semibold text-[#0A0A0B] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      Got it
                    </button>
                  </div>
                </div>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </section>
  );

  if (!showTopBar) {
    return stageContent;
  }

  return (
    <div className="min-h-screen w-full bg-[#050507] text-white flex flex-col overflow-x-hidden">
      <header className="relative z-30 h-16 border-b border-white/10 bg-[#050507]/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
            <CrownIcon className="w-4 h-4 sm:w-5 sm:h-5" glow />
            <span className="font-jakarta font-bold text-sm sm:text-base tracking-tight text-white">
              Toxicology <span className="text-[#E62B2B]">×</span>{' '}
              <span className="text-[#E06C47]">Avp100x</span>
            </span>
          </div>

          <div className="hidden md:flex items-center">
            <EnvironmentQuickSwitcher
              active="landing"
              onSwitch={(target) => {
                if (target === 'lab') onOpenToxicology('lab');
                else if (target === 'avp') {
                  if (onEnterAvp) onEnterAvp();
                  else onSelectTab('playbooks');
                }
              }}
            />
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton compact />

            {onOpenGuide && (
              <button
                type="button"
                onClick={onOpenGuide}
                aria-label="Open platform guide"
                className="inline-flex min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 rounded-full border border-white/15 hover:border-white/35 text-xs font-medium text-[#D4D4D8] hover:text-white items-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
              >
                <Compass className="w-3.5 h-3.5 text-[#E06C47]" />
                <span className="hidden sm:inline">Guide</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onOpenToxicology('lab')}
              className="md:hidden min-h-[38px] px-3 rounded-full border border-[#E62B2B]/55 hover:bg-[#E62B2B] text-xs font-heading font-bold text-white whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E62B2B]"
            >
              Lab
            </button>

            <button
              type="button"
              onClick={() => (onEnterAvp ? onEnterAvp() : onSelectTab('playbooks'))}
              className="md:hidden min-h-[38px] px-3 rounded-full bg-[#E06C47] hover:bg-[#ea7d5a] text-xs font-jakarta font-semibold text-[#0A0A0B] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              AVP
            </button>
          </div>
        </div>
      </header>

      {stageContent}
    </div>
  );
};
