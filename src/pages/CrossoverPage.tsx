import React, { useCallback, useEffect, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type PanInfo,
} from 'motion/react';
import { ArrowLeft, ArrowRight, Play, Terminal } from 'lucide-react';
import { CrownIcon } from '../components/ui/CrownIcon';
import { CrossoverScene } from '../components/CrossoverScene';
import { EnvironmentQuickSwitcher } from '../components/EnvironmentQuickSwitcher';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { LiveMemecoinTicker } from '../components/LiveMemecoinTicker';
import { AccountMenuButton } from '../components/AccountMenuButton';
import type { AvpHubTab, CrossoverSide } from '../types';

export interface CrossoverPageProps {
  onSelectTab: (tab: AvpHubTab) => void;
  onOpenWizard: () => void;
  onOpenToxicology: (targetRoute?: 'lab' | 'archive', scanInput?: string) => void;
  showTopBar?: boolean;
  onOpenGuide?: () => void;
  onEnterAvp?: () => void;
  onOpenAdmin?: () => void;
  onOpenReleases?: () => void;
  user?: {
    displayName?: string | null;
    email?: string | null;
    photoURL?: string | null;
  } | null;
  signingIn?: boolean;
  onSignIn?: () => Promise<void> | void;
  onLogout?: () => Promise<void> | void;
}

type GateFocus = 'center' | 'toxicology' | 'avp';

const SWIPE_THRESHOLD_PX = 72;
const SWIPE_VELOCITY_THRESHOLD = 320;

const LEFT_PREVIEW_ROWS = [
  { num: '01', text: 'RugCheck, GoPlus & Bubblemaps contract audits' },
  { num: '02', text: 'Solana wallet holdings & toxic supply flags' },
  { num: '03', text: 'Honest "Could Not Check" abstention policy' },
];

const RIGHT_PREVIEW_ROWS = [
  { num: '01', text: 'Avp100x Narrative Engine & plain-English breakdowns' },
  { num: '02', text: 'Server-proxied Prompt Studio & CLAUDE.md builder' },
  { num: '03', text: 'Live precision/recall benchmarks & workflows' },
];

export const CrossoverPage: React.FC<CrossoverPageProps> = ({
  onSelectTab,
  onOpenToxicology,
  showTopBar = false,
  onOpenGuide,
  onEnterAvp,
  onOpenAdmin,
  onOpenReleases,
  user = null,
  signingIn = false,
  onSignIn,
  onLogout,
}) => {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [sceneSide, setSceneSide] = useState<CrossoverSide>('toxicology');
  const [gateFocus, setGateFocus] = useState<GateFocus>('center');
  const [flashState, setFlashState] = useState<{ side: CrossoverSide; key: number } | null>(null);
  const [flashNonce, setFlashNonce] = useState(0);
  const [dragDirection, setDragDirection] = useState<GateFocus>('center');

  const dragX = useMotionValue(0);
  const cardRotate = useTransform(dragX, [-220, 0, 220], [-4.5, 0, 4.5]);

  const enterToxicology = useCallback(
    (route: 'lab' | 'archive' = 'lab', scanInput?: string) => {
      setSceneSide('toxicology');
      setGateFocus('toxicology');
      setFlashNonce((n) => n + 1);
      if (!prefersReducedMotion) {
        setFlashState({ side: 'toxicology', key: Date.now() });
      }
      onOpenToxicology(route, scanInput);
    },
    [onOpenToxicology, prefersReducedMotion],
  );

  const enterAvpLab = useCallback(() => {
    setSceneSide('avp');
    setGateFocus('avp');
    setFlashNonce((n) => n + 1);
    if (!prefersReducedMotion) {
      setFlashState({ side: 'avp', key: Date.now() });
    }
    if (onEnterAvp) {
      onEnterAvp();
    } else {
      onSelectTab('playbooks');
    }
  }, [onEnterAvp, onSelectTab, prefersReducedMotion]);

  // Sync live drag progress to directional glow & dot progress indicator
  useEffect(() => {
    const unsubscribe = dragX.on('change', (latest) => {
      if (latest <= -18) {
        setDragDirection('toxicology');
        setSceneSide('toxicology');
      } else if (latest >= 18) {
        setDragDirection('avp');
        setSceneSide('avp');
      } else {
        setDragDirection('center');
      }
    });
    return () => unsubscribe();
  }, [dragX]);

  // Clear radial flash overlay cleanly
  useEffect(() => {
    if (!flashState) return;
    const timer = window.setTimeout(() => setFlashState(null), 650);
    return () => window.clearTimeout(timer);
  }, [flashState]);

  // Arrow-key directional entry (Left -> Toxicology Archive, Right -> Avp100x Lab)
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
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        enterToxicology('lab');
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        enterAvpLab();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enterAvpLab, enterToxicology]);

  const handleCardDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    setDragDirection('center');
    if (info.offset.x < -SWIPE_THRESHOLD_PX || info.velocity.x < -SWIPE_VELOCITY_THRESHOLD) {
      enterToxicology('lab');
      return;
    }
    if (info.offset.x > SWIPE_THRESHOLD_PX || info.velocity.x > SWIPE_VELOCITY_THRESHOLD) {
      enterAvpLab();
    }
  };

  const effectiveFocus: GateFocus = dragDirection !== 'center' ? dragDirection : gateFocus;
  const isLeftHighlight = effectiveFocus === 'toxicology';
  const isRightHighlight = effectiveFocus === 'avp';

  const stageContent = (
    <section
      aria-labelledby="crossover-heading"
      className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-[#050507] px-4 py-6 text-white sm:px-6 sm:py-10"
    >
      {/* Subtle Dual-Pole Ambient Wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 22% 48%, rgba(225,0,0,0.14), transparent 46%), radial-gradient(circle at 78% 48%, rgba(249,115,22,0.14), transparent 46%)',
        }}
      />

      {/* Three.js Backdrop */}
      <CrossoverScene
        activeSide={sceneSide}
        flashNonce={flashNonce}
        reducedMotion={prefersReducedMotion}
      />

      {/* Radial Flash Overlay on Swipe Entry */}
      <AnimatePresence>
        {!prefersReducedMotion && flashState && (
          <motion.div
            key={flashState.key}
            aria-hidden="true"
            initial={{ opacity: 0.5 }}
            animate={{ opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
            className="pointer-events-none fixed inset-0 z-30"
            style={{
              background:
                flashState.side === 'avp'
                  ? 'radial-gradient(circle at 50% 48%, rgba(249,115,22,0.45), rgba(249,115,22,0.08) 45%, transparent 72%)'
                  : 'radial-gradient(circle at 50% 48%, rgba(225,0,0,0.45), rgba(225,0,0,0.08) 45%, transparent 72%)',
            }}
          />
        )}
      </AnimatePresence>

      {/* Sole Clean Front Door: CROSSOVER · TWO ARCHIVES, ONE SIGNAL */}
      <div className="relative z-10 flex w-full max-w-4xl flex-col items-center">
        <motion.div
          drag={prefersReducedMotion ? false : 'x'}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.32}
          dragSnapToOrigin
          onDragEnd={handleCardDragEnd}
          style={prefersReducedMotion ? undefined : { x: dragX, rotate: cardRotate }}
          className={`w-full touch-pan-y select-none rounded-[24px] border bg-[#090D16]/88 backdrop-blur-xl transition-all duration-300 ${
            isLeftHighlight
              ? 'border-[#E10000]/80 shadow-[0_0_54px_rgba(225,0,0,0.28)]'
              : isRightHighlight
                ? 'border-[#F97316]/80 shadow-[0_0_54px_rgba(249,115,22,0.28)]'
                : 'border-white/15 shadow-[0_24px_64px_rgba(0,0,0,0.75)]'
          } ${prefersReducedMotion ? '' : 'cursor-grab active:cursor-grabbing'}`}
        >
          {/* Card Header */}
          <div className="border-b border-white/10 px-5 pt-5 pb-4 text-center sm:px-8 sm:pt-7 sm:pb-5">
            <p className="font-mono-handle text-xs font-semibold uppercase tracking-[0.2em] text-[#D4D4D8]">
              CROSSOVER · TWO ARCHIVES, ONE SIGNAL
            </p>
            <h1
              id="crossover-heading"
              className="mt-2 font-heading text-2xl font-bold leading-[1.1] tracking-tight text-white [text-wrap:balance] sm:text-4xl"
            >
              Evidence on the left.{' '}
              <span className="text-[#F97316]">Agents on the right.</span>
            </h1>
          </div>

          {/* Dual Gate Lanes Inside Sole Card */}
          <div className="grid grid-cols-1 divide-y divide-white/10 md:grid-cols-2 md:divide-x md:divide-y-0">
            {/* LEFT GATE: Toxicology Archive (@toxicologyavp · Crimson Red) */}
            <div
              onMouseEnter={() => {
                setGateFocus('toxicology');
                setSceneSide('toxicology');
              }}
              onMouseLeave={() => setGateFocus('center')}
              className={`flex flex-col justify-between gap-5 p-5 transition-colors duration-300 sm:p-7 ${
                isLeftHighlight ? 'bg-[#E10000]/[0.07]' : ''
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-mono-handle text-xs font-semibold uppercase tracking-[0.14em] text-[#EF4444]">
                    <CrownIcon className="h-4 w-4 shrink-0 stroke-[#E10000]" glow />
                    <span>Toxicology Archive</span>
                  </span>
                  <span className="font-mono-handle text-[11px] text-[#A1A1AA]">
                    @toxicologyavp
                  </span>
                </div>

                <p className="text-sm leading-relaxed text-[#D4D4D8] line-clamp-2">
                  Evidence-first memecoin forensics, toxic supply flags, and honest abstention when upstream feeds fail.
                </p>

                {/* Numbered Preview Rows (01, 02, 03) */}
                <ul className="space-y-2" aria-label="Toxicology Archive capabilities">
                  {LEFT_PREVIEW_ROWS.map((row) => (
                    <li
                      key={row.num}
                      className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#050507]/85 px-3 py-2 text-xs text-[#E4E4E7]"
                    >
                      <span className="font-mono-handle font-bold text-[#EF4444] shrink-0">
                        {row.num}
                      </span>
                      <span className="min-w-0 truncate">{row.text}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* ONE Primary CTA Button */}
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => enterToxicology('lab')}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#E10000] px-4 text-sm font-heading font-bold text-white transition-all duration-200 hover:bg-[#EF4444] shadow-[0_0_24px_rgba(225,0,0,0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Play className="h-4 w-4 fill-current shrink-0" aria-hidden="true" />
                <span>Enter Toxicology Archive</span>
              </button>
            </div>

            {/* RIGHT GATE: Avp100x Lab (@Avp100x · Burnt Orange) */}
            <div
              onMouseEnter={() => {
                setGateFocus('avp');
                setSceneSide('avp');
              }}
              onMouseLeave={() => setGateFocus('center')}
              className={`flex flex-col justify-between gap-5 p-5 transition-colors duration-300 sm:p-7 ${
                isRightHighlight ? 'bg-[#F97316]/[0.07]' : ''
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-handle text-xs font-semibold uppercase tracking-[0.14em] text-[#F97316]">
                    Avp100x Lab
                  </span>
                  <span className="font-mono-handle text-[11px] text-[#A1A1AA]">
                    @Avp100x
                  </span>
                </div>

                <p className="text-sm leading-relaxed text-[#D4D4D8] line-clamp-2">
                  AI agents, narrative engine context for learners, and production Web3 builder tooling.
                </p>

                {/* Numbered Preview Rows (01, 02, 03) */}
                <ul className="space-y-2" aria-label="Avp100x Lab capabilities">
                  {RIGHT_PREVIEW_ROWS.map((row) => (
                    <li
                      key={row.num}
                      className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#050507]/85 px-3 py-2 text-xs text-[#E4E4E7]"
                    >
                      <span className="font-mono-handle font-bold text-[#F97316] shrink-0">
                        {row.num}
                      </span>
                      <span className="min-w-0 truncate">{row.text}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* ONE Primary CTA Button */}
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={enterAvpLab}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#F97316] px-4 text-sm font-jakarta font-bold text-[#09090B] transition-all duration-200 hover:bg-[#EA580C] shadow-[0_0_24px_rgba(249,115,22,0.3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Terminal className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Enter Avp100x Studio</span>
              </button>
            </div>
          </div>
        </motion.div>

        {/* Subtle Directional Cues ("← Evidence" | "Agents →") & Dot Progress Indicator */}
        <div className="mt-5 flex w-full max-w-md items-center justify-between gap-3 px-1">
          <button
            type="button"
            onClick={() => enterToxicology('lab')}
            onMouseEnter={() => {
              setGateFocus('toxicology');
              setSceneSide('toxicology');
            }}
            onMouseLeave={() => setGateFocus('center')}
            className={`inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-lg px-3 font-mono-handle text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444] ${
              isLeftHighlight
                ? 'bg-[#E10000]/15 text-[#EF4444]'
                : 'text-[#B4B4BE] hover:text-[#EF4444]'
            }`}
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Evidence</span>
          </button>

          {/* Dot Progress Indicator */}
          <div
            role="group"
            aria-label="Crossover gate position"
            className="flex items-center gap-2"
          >
            <button
              type="button"
              onClick={() => enterToxicology('lab')}
              aria-label="Enter Toxicology Archive (Evidence)"
              className="flex min-h-[44px] min-w-[28px] items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]"
            >
              <span
                className={`block h-2 rounded-full transition-all duration-200 ${
                  isLeftHighlight ? 'w-6 bg-[#E10000]' : 'w-2 bg-[#E10000]/45'
                }`}
              />
            </button>
            <span
              aria-hidden="true"
              className={`block h-2 rounded-full transition-all duration-200 ${
                effectiveFocus === 'center' ? 'w-6 bg-white' : 'w-2 bg-white/30'
              }`}
            />
            <button
              type="button"
              onClick={enterAvpLab}
              aria-label="Enter Avp100x Lab (Agents)"
              className="flex min-h-[44px] min-w-[28px] items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]"
            >
              <span
                className={`block h-2 rounded-full transition-all duration-200 ${
                  isRightHighlight ? 'w-6 bg-[#F97316]' : 'w-2 bg-[#F97316]/45'
                }`}
              />
            </button>
          </div>

          <button
            type="button"
            onClick={enterAvpLab}
            onMouseEnter={() => {
              setGateFocus('avp');
              setSceneSide('avp');
            }}
            onMouseLeave={() => setGateFocus('center')}
            className={`inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-lg px-3 font-mono-handle text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] ${
              isRightHighlight
                ? 'bg-[#F97316]/15 text-[#F97316]'
                : 'text-[#B4B4BE] hover:text-[#F97316]'
            }`}
          >
            <span>Agents</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );

  if (!showTopBar) {
    return stageContent;
  }

  return (
    <div className="flex min-h-screen w-full flex-col overflow-x-hidden bg-[#050507] text-white">
      <header className="relative z-40 h-16 border-b border-white/10 bg-[#050507]/95 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 shrink-0 items-center gap-2 whitespace-nowrap">
            <CrownIcon className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" glow />
            <span className="font-jakarta text-sm font-bold tracking-tight text-white sm:text-base">
              Toxicology <span className="text-[#E10000]">×</span>{' '}
              <span className="text-[#F97316]">Avp100x</span>
            </span>
          </div>

          <div className="hidden items-center md:flex">
            <EnvironmentQuickSwitcher
              active="landing"
              onSwitch={(target) => {
                if (target === 'lab') enterToxicology('lab');
                else if (target === 'avp') enterAvpLab();
              }}
            />
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <div className="hidden md:flex items-center">
              <PWAInstallButton compact />
            </div>

            {onOpenAdmin && onSignIn && onLogout && onOpenReleases ? (
              <AccountMenuButton
                accentHex={sceneSide === 'avp' ? '#F97316' : '#E10000'}
                isLab={sceneSide !== 'avp'}
                user={user}
                signingIn={signingIn}
                onSignIn={onSignIn}
                onLogout={onLogout}
                onOpenReleases={onOpenReleases}
                onOpenAdmin={onOpenAdmin}
                onOpenGuide={onOpenGuide}
              />
            ) : null}
          </div>
        </div>
      </header>

      {/* Live Memecoin Ticker Stream immediately below the header */}
      <LiveMemecoinTicker onSelectCoin={(address) => enterToxicology('lab', address)} />

      {stageContent}
    </div>
  );
};
