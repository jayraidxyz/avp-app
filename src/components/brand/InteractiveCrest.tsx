import React, { useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useTransform, type PanInfo } from 'motion/react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { CrownIcon } from '../ui/CrownIcon';
import type { PlatformEnvironment } from '../../types';

interface InteractiveCrestProps {
  focusedSide: 'avp' | 'lab' | null;
  onFocusChange: (side: 'avp' | 'lab' | null) => void;
  onSelectEnvironment: (env: Exclude<PlatformEnvironment, 'landing'>) => void;
}

const SWIPE_THRESHOLD = 64;

export const InteractiveCrest: React.FC<InteractiveCrestProps> = ({
  focusedSide,
  onFocusChange,
  onSelectEnvironment,
}) => {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const dragX = useMotionValue(0);
  const [isDragging, setIsDragging] = useState(false);

  const rotateZ = useTransform(dragX, [-140, 140], [-14, 14]);
  const avpGlowOpacity = useTransform(dragX, [-120, 0], [0.95, 0.2]);
  const labGlowOpacity = useTransform(dragX, [0, 120], [0.2, 0.95]);

  const handleDrag = () => {
    const x = dragX.get();
    if (x < -22) {
      onFocusChange('avp');
    } else if (x > 22) {
      onFocusChange('lab');
    } else {
      onFocusChange(null);
    }
  };

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    setIsDragging(false);
    if (info.offset.x <= -SWIPE_THRESHOLD || info.velocity.x < -380) {
      onSelectEnvironment('avp');
    } else if (info.offset.x >= SWIPE_THRESHOLD || info.velocity.x > 380) {
      onSelectEnvironment('lab');
    } else {
      onFocusChange(null);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onFocusChange('avp');
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      onFocusChange('lab');
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelectEnvironment(focusedSide === 'lab' ? 'lab' : 'avp');
    }
  };

  const isAvpDominant = focusedSide === 'avp';
  const isLabDominant = focusedSide === 'lab';

  return (
    <div className="flex flex-col items-center gap-3.5 select-none">
      {/* Swipe Track Container */}
      <div className="relative flex items-center justify-center w-[280px] sm:w-[340px] h-[144px] sm:h-[164px]">
        {/* Directional Rail */}
        <div
          aria-hidden="true"
          className="absolute inset-x-3 h-14 rounded-full bg-[#09090C]/90 border border-white/15 flex items-center justify-between px-4"
        >
          <span
            className={`font-mono-handle text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1 transition-colors ${
              isAvpDominant ? 'text-[#E06C47]' : 'text-[#D4D4D8]'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            AVP
          </span>

          <span
            className={`font-mono-handle text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1 transition-colors ${
              isLabDominant ? 'text-[#E62B2B]' : 'text-[#D4D4D8]'
            }`}
          >
            LAB
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </div>

        {/* Center Draggable Brand Crest */}
        <motion.div
          role="slider"
          tabIndex={0}
          aria-label="Interactive AVP100x and Lab switcher crest. Drag left for AVP or right for Lab, or use arrow keys and Enter."
          aria-valuetext={
            isAvpDominant ? 'AVP100x Primary selected' : isLabDominant ? 'Lab Sandbox selected' : 'Centered'
          }
          drag={prefersReducedMotion ? false : 'x'}
          dragConstraints={{ left: -110, right: 110 }}
          dragElastic={0.22}
          dragSnapToOrigin
          style={{
            x: dragX,
            rotate: prefersReducedMotion ? 0 : rotateZ,
          }}
          onDragStart={() => setIsDragging(true)}
          onDrag={handleDrag}
          onDragEnd={handleDragEnd}
          onKeyDown={handleKeyDown}
          whileHover={prefersReducedMotion ? undefined : { scale: 1.04 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
          className={`relative z-20 w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-[#070709] border-2 flex items-center justify-center cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
            isAvpDominant
              ? 'border-[#E06C47] shadow-[0_0_40px_rgba(224,108,71,0.45)]'
              : isLabDominant
                ? 'border-[#E62B2B] shadow-[0_0_40px_rgba(230,43,43,0.45)]'
                : 'border-white/30 shadow-[0_0_32px_rgba(224,108,71,0.24)]'
          }`}
        >
          {/* Dual-temperature halo rings */}
          <motion.span
            aria-hidden="true"
            style={{ opacity: avpGlowOpacity }}
            className="pointer-events-none absolute -inset-1 rounded-full border border-[#E06C47]/70"
          />
          <motion.span
            aria-hidden="true"
            style={{ opacity: labGlowOpacity }}
            className="pointer-events-none absolute -inset-1 rounded-full border border-[#E62B2B]/70"
          />

          {/* Crest Emblem Core */}
          <div className="relative flex flex-col items-center justify-center text-center pointer-events-none">
            <CrownIcon
              className={`w-10 h-10 sm:w-11 sm:h-11 transition-colors ${
                isAvpDominant
                  ? 'stroke-[#E06C47]'
                  : isLabDominant
                    ? 'stroke-[#E62B2B]'
                    : 'stroke-[#E06C47]'
              }`}
            />
            <span className="font-mono-handle text-[11px] font-bold tracking-[0.18em] text-white mt-0.5">
              AVP100X
            </span>
          </div>
        </motion.div>
      </div>

      {/* Accessible Click Fallbacks + Status Caption */}
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onMouseEnter={() => onFocusChange('avp')}
          onMouseLeave={() => !isDragging && onFocusChange(null)}
          onClick={() => onSelectEnvironment('avp')}
          className="min-h-[44px] px-4 rounded-full bg-[#E06C47] hover:bg-[#ea7d5a] text-[#09090B] font-jakarta font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Enter AVP100x</span>
        </button>

        <button
          type="button"
          onMouseEnter={() => onFocusChange('lab')}
          onMouseLeave={() => !isDragging && onFocusChange(null)}
          onClick={() => onSelectEnvironment('lab')}
          className="min-h-[44px] px-4 rounded-full bg-[#121216] border border-[#E62B2B]/75 hover:bg-[#E62B2B] hover:border-[#E62B2B] text-white font-heading font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <span>Enter Lab</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <p className="font-mono-handle text-xs text-[#D4D4D8] text-center">
        Swipe crest left for AVP (Primary) · right for Lab (Sandbox)
      </p>
    </div>
  );
};
