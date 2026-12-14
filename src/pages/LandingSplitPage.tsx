import React, { useState } from 'react';
import { motion, useReducedMotion, type PanInfo } from 'motion/react';
import {
  ArrowRight,
  Compass,
  FlaskConical,
  Layers,
  ShieldCheck,
  Terminal,
  Wand2,
} from 'lucide-react';
import { useEnvironment } from '../context/EnvironmentContext';
import { CrownIcon } from '../components/ui/CrownIcon';
import { InteractiveCrest } from '../components/brand/InteractiveCrest';
import type { ViewingMode } from '../types';

interface LandingSplitPageProps {
  onOpenGuide?: () => void;
}

export const LandingSplitPage: React.FC<LandingSplitPageProps> = ({ onOpenGuide }) => {
  const { viewingMode, setViewingMode, switchEnvironment } = useEnvironment();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [focusedSide, setFocusedSide] = useState<'avp' | 'lab' | null>(null);
  const [brandArtworkFailed, setBrandArtworkFailed] = useState(false);

  const handleEnvironmentEnter = (env: 'avp' | 'lab') => {
    switchEnvironment(env, {
      reason: env === 'lab' ? 'Entered Companion Lab via Split-Screen Crest' : undefined,
    });
  };

  const handleMobileSwipeStage = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x < -75) {
      handleEnvironmentEnter('lab');
    } else if (info.offset.x > 75) {
      handleEnvironmentEnter('avp');
    }
  };

  const leftFlex = focusedSide === 'avp' ? 1.24 : focusedSide === 'lab' ? 0.76 : 1;
  const rightFlex = focusedSide === 'lab' ? 1.24 : focusedSide === 'avp' ? 0.76 : 1;

  return (
    <div className="min-h-screen bg-[#060608] text-white flex flex-col overflow-x-hidden">
      {/* Top Minimal Brand & Solution Mode Bar */}
      <header className="relative z-30 h-16 border-b border-white/10 bg-[#060608]/95">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-line Wordmark */}
          <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
            <CrownIcon className="w-5 h-5 stroke-[#E06C47]" />
            <span className="font-jakarta font-bold text-base sm:text-lg tracking-tight text-white">
              Avp100x<span className="text-[#E06C47]">.ai</span>
            </span>
          </div>

          {/* Zone 2: Viewing Solution Toggle (HERE vs THERE Mode) */}
          <div
            role="group"
            aria-label="Presentation viewing mode"
            className="hidden md:flex items-center gap-1 p-1 rounded-lg bg-[#111115] border border-white/10"
          >
            {(
              [
                { id: 'here', label: 'HERE Mode · Unified Shell' },
                { id: 'there', label: 'THERE Mode · Separate Destinations' },
              ] as { id: ViewingMode; label: string }[]
            ).map((mode) => {
              const active = viewingMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setViewingMode(mode.id)}
                  aria-pressed={active}
                  className={`min-h-[36px] px-3 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47] ${
                    active
                      ? 'bg-[#E06C47] text-[#09090B] font-semibold'
                      : 'text-[#D4D4D8] hover:text-white'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            {onOpenGuide && (
              <button
                type="button"
                onClick={onOpenGuide}
                aria-label="Open platform guide"
                className="hidden sm:inline-flex min-h-[40px] px-3 rounded-lg border border-white/15 hover:border-white/35 text-xs font-medium text-[#D4D4D8] hover:text-white items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
              >
                <Compass className="w-3.5 h-3.5 text-[#E06C47]" />
                <span>Guide</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleEnvironmentEnter('avp')}
              className="min-h-[40px] px-4 rounded-lg bg-[#E06C47] hover:bg-[#ea7d5a] text-[#09090B] font-jakarta font-bold text-xs sm:text-sm whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span>Open AVP100x</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Viewing Mode Switcher */}
      <div className="md:hidden bg-[#09090C] border-b border-white/10 px-4 py-2 flex items-center justify-center">
        <div
          role="group"
          aria-label="Mobile presentation viewing mode"
          className="flex items-center gap-1 p-1 rounded-lg bg-[#121216] border border-white/10 w-full max-w-sm"
        >
          {(
            [
              { id: 'here', label: 'HERE · Unified' },
              { id: 'there', label: 'THERE · Separate' },
            ] as { id: ViewingMode; label: string }[]
          ).map((mode) => {
            const active = viewingMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setViewingMode(mode.id)}
                aria-pressed={active}
                className={`flex-1 min-h-[38px] px-2 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  active ? 'bg-[#E06C47] text-[#09090B] font-semibold' : 'text-[#D4D4D8]'
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split-Screen Stage */}
      <main className="relative flex-1 flex flex-col">
        {/* Subtle Reference Brand Artwork Texture (non-intrusive backdrop behind split seam) */}
        {!brandArtworkFailed && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.12]"
          >
            <img
              src="/assets/aistudio/1797266601174_5974abcb.jpg"
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setBrandArtworkFailed(true)}
              className="w-full h-full object-cover object-center blur-[3px] scale-105"
            />
          </div>
        )}

        {/* Interactive Split Panes */}
        <motion.div
          drag={prefersReducedMotion ? false : 'x'}
          dragSnapToOrigin
          dragElastic={0.1}
          onDragEnd={handleMobileSwipeStage}
          className="relative z-10 flex-1 flex flex-col lg:flex-row items-stretch touch-pan-y"
        >
          {/* LEFT ZONE — AVP (PRIMARY ENVIRONMENT) */}
          <motion.section
            aria-labelledby="split-avp-heading"
            animate={{
              flexGrow: leftFlex,
              opacity: focusedSide === 'lab' ? 0.62 : 1,
            }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 220, damping: 28 }
            }
            onMouseEnter={() => setFocusedSide('avp')}
            onMouseLeave={() => setFocusedSide(null)}
            className="relative flex-1 basis-0 avp-grid-bg bg-[#0A0A0D]/90 border-b lg:border-b-0 lg:border-r border-white/10 px-6 sm:px-10 lg:px-14 py-10 sm:py-14 lg:py-16 flex flex-col justify-between min-h-[380px] lg:min-h-[calc(100vh-8rem)]"
          >
            {/* Atmospheric orange corner illumination */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 18% 25%, rgba(224,108,71,0.18), transparent 55%)',
              }}
            />

            <div className="relative z-10 max-w-lg space-y-5">
              <div className="flex items-center gap-2 text-xs font-mono-handle text-[#E06C47] tracking-wider uppercase">
                <span>Primary Application</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#D4D4D8]">Default Destination</span>
              </div>

              <h1
                id="split-avp-heading"
                className="font-jakarta font-extrabold text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.06] tracking-tight text-white [text-wrap:balance]"
              >
                Avp100x<span className="text-[#E06C47]">.ai</span>
              </h1>

              <p className="font-dm text-base sm:text-lg text-[#D4D4D8] leading-relaxed max-w-md">
                Structured AI workflow engineering, live prompt verification, and production agent tooling designed for disciplined teams.
              </p>

              <div className="pt-2 space-y-2.5 border-t border-white/10">
                <div className="flex items-center gap-3 text-sm text-[#E4E4E7]">
                  <Layers className="w-4 h-4 text-[#E06C47] shrink-0" />
                  <span>Production Playbooks &amp; Workflow Templates</span>
                </div>
                <div className="flex items-center gap-3 text-sm text-[#E4E4E7]">
                  <Terminal className="w-4 h-4 text-[#E06C47] shrink-0" />
                  <span>Interactive Gemini Prompt Engineering Studio</span>
                </div>
                <div className="flex items-center gap-3 text-sm text-[#E4E4E7]">
                  <Wand2 className="w-4 h-4 text-[#E06C47] shrink-0" />
                  <span>Guided CLAUDE.md Agent Workspace Configurator</span>
                </div>
              </div>
            </div>

            <div className="relative z-10 pt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleEnvironmentEnter('avp')}
                className="min-h-[46px] px-6 rounded-full bg-[#E06C47] hover:bg-[#ea7d5a] text-[#09090B] font-jakarta font-bold text-sm inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span>Enter AVP100x</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="font-mono-handle text-xs text-[#B4B4BE]">/avp100x</span>
            </div>
          </motion.section>

          {/* CENTER MOBILE / TABLET CREST DIVIDER (< lg) */}
          <div className="lg:hidden relative z-30 -my-6 py-8 px-4 bg-[#060608] border-y border-white/10 flex justify-center">
            <InteractiveCrest
              focusedSide={focusedSide}
              onFocusChange={setFocusedSide}
              onSelectEnvironment={handleEnvironmentEnter}
            />
          </div>

          {/* RIGHT ZONE — LAB (EXPERIMENTAL COMPANION SANDBOX) */}
          <motion.section
            aria-labelledby="split-lab-heading"
            animate={{
              flexGrow: rightFlex,
              opacity: focusedSide === 'avp' ? 0.62 : 1,
            }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 220, damping: 28 }
            }
            onMouseEnter={() => setFocusedSide('lab')}
            onMouseLeave={() => setFocusedSide(null)}
            className="relative flex-1 basis-0 bg-[#050507]/95 px-6 sm:px-10 lg:px-14 lg:pl-20 py-10 sm:py-14 lg:py-16 flex flex-col justify-between min-h-[380px] lg:min-h-[calc(100vh-8rem)]"
          >
            {/* Atmospheric crimson laboratory lighting */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 82% 28%, rgba(230,43,43,0.19), transparent 55%)',
              }}
            />

            <div className="relative z-10 max-w-lg lg:ml-auto lg:text-right space-y-5">
              <div className="flex items-center lg:justify-end gap-2 text-xs font-mono-handle text-[#FF554A] tracking-wider uppercase">
                <span>Companion Workspace</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#D4D4D8]">Experimental Sandbox</span>
              </div>

              <h2
                id="split-lab-heading"
                className="font-heading font-bold text-[clamp(2.1rem,3.8vw,3.35rem)] leading-[1.06] tracking-tight text-white [text-wrap:balance]"
              >
                TOXICOLOGY <span className="text-[#E62B2B]">LAB</span>
              </h2>

              <p className="font-dm text-base sm:text-lg text-[#D4D4D8] leading-relaxed max-w-md lg:ml-auto">
                Adversarial testing ground for 5-stage live 3D diagnostics, experimental benchmarks, and verified Web3 research modules.
              </p>

              <div className="pt-2 space-y-2.5 border-t border-white/10">
                <div className="flex items-center lg:justify-end gap-3 text-sm text-[#E4E4E7]">
                  <span className="lg:order-1">5-Stage Interactive 3D Token &amp; Risk Diagnostics</span>
                  <FlaskConical className="w-4 h-4 text-[#E62B2B] shrink-0 lg:order-2" />
                </div>
                <div className="flex items-center lg:justify-end gap-3 text-sm text-[#E4E4E7]">
                  <span className="lg:order-1">3-Step Protocol Filter &amp; Append-Only Track Record</span>
                  <ShieldCheck className="w-4 h-4 text-[#E62B2B] shrink-0 lg:order-2" />
                </div>
                <div className="flex items-center lg:justify-end gap-3 text-sm text-[#E4E4E7]">
                  <span className="lg:order-1">Interactive Crossover Showcase &amp; Research Archive</span>
                  <CrownIcon className="w-4 h-4 stroke-[#E62B2B] shrink-0 lg:order-2" />
                </div>
              </div>
            </div>

            <div className="relative z-10 pt-8 flex flex-wrap items-center lg:justify-end gap-3">
              <span className="font-mono-handle text-xs text-[#B4B4BE] order-2 lg:order-1">/lab</span>
              <button
                type="button"
                onClick={() => handleEnvironmentEnter('lab')}
                className="order-1 lg:order-2 min-h-[46px] px-6 rounded-full bg-[#131318] border border-[#E62B2B]/80 hover:bg-[#E62B2B] text-white font-heading font-bold text-sm inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span>Launch Lab Sandbox</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </motion.section>

          {/* DESKTOP FLOATING CENTRAL INTERACTIVE CREST (>= lg) */}
          <div className="hidden lg:flex pointer-events-none absolute inset-0 z-30 items-center justify-center">
            <div className="pointer-events-auto">
              <InteractiveCrest
                focusedSide={focusedSide}
                onFocusChange={setFocusedSide}
                onSelectEnvironment={handleEnvironmentEnter}
              />
            </div>
          </div>
        </motion.div>
      </main>

      {/* Clean Quiet Footer */}
      <footer className="relative z-20 border-t border-white/10 bg-[#060608] py-3.5 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-[#B4B4BE]">
          <span>
            Active Viewing Mode:{' '}
            <strong className="text-white">
              {viewingMode === 'here' ? 'HERE (Unified Dual-Environment Shell)' : 'THERE (Separate Route Destinations)'}
            </strong>
          </span>
          <span>Avp100x.ai Primary Platform · Companion Toxicology Lab</span>
        </div>
      </footer>
    </div>
  );
};
