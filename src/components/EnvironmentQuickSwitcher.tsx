import React from 'react';
import { ArrowLeftRight, FlaskConical, Sparkles } from 'lucide-react';
import type { PlatformEnvironment } from '../types';

interface EnvironmentQuickSwitcherProps {
  active: PlatformEnvironment;
  onSwitch: (target: PlatformEnvironment) => void;
  light?: boolean;
  compact?: boolean;
}

export const EnvironmentQuickSwitcher: React.FC<EnvironmentQuickSwitcherProps> = ({
  active,
  onSwitch,
  light = false,
  compact = false,
}) => {
  const items: {
    id: PlatformEnvironment;
    label: string;
    activeClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'landing',
      label: 'Home',
      activeClass: light
        ? 'bg-[#18181B] text-white'
        : 'bg-white/15 text-white',
      Icon: ArrowLeftRight,
    },
    {
      id: 'avp',
      label: 'AVP100x',
      activeClass: 'bg-[#E06C47] text-[#0A0A0B] font-semibold',
      Icon: Sparkles,
    },
    {
      id: 'lab',
      label: 'Lab',
      activeClass: 'bg-[#E62B2B] text-white font-semibold',
      Icon: FlaskConical,
    },
  ];

  return (
    <div
      role="navigation"
      aria-label="Quick environment switcher"
      className={`inline-flex items-center p-0.5 rounded-full border shrink-0 ${
        light
          ? 'bg-[#EFEDE9] border-[#D6D3CE]'
          : 'bg-black/70 border-white/15'
      }`}
    >
      {items.map(({ id, label, activeClass, Icon }) => {
        const isActive = active === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSwitch(id)}
            aria-current={isActive ? 'page' : undefined}
            className={`${
              compact ? 'min-h-[32px] px-2.5 text-[11px]' : 'min-h-[34px] px-3 text-xs'
            } rounded-full inline-flex items-center gap-1 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47] ${
              isActive
                ? activeClass
                : light
                  ? 'text-[#52525B] hover:text-[#18181B]'
                  : 'text-[#B4B4BE] hover:text-white'
            }`}
          >
            <Icon className="w-3 h-3 shrink-0" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
};
