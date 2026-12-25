import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  light?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  light = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIOSGuide(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showIOSGuide]);

  if (isInstalled) return null;

  const baseClass = light
    ? 'border-[#D6D3CE] hover:border-[#E06C47] text-[#18181B] bg-white/80'
    : 'border-white/15 hover:border-[#E06C47] text-[#D4D4D8] hover:text-white bg-black/50';

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        aria-label="Install Crossover app"
        className={`${
          compact ? 'min-h-[44px] px-3 text-xs' : 'min-h-[44px] px-3.5 text-xs'
        } rounded-full border inline-flex items-center gap-1.5 font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47] ${baseClass}`}
      >
        <Download className="w-3.5 h-3.5 text-[#E06C47] shrink-0" />
        <span className={compact ? 'hidden sm:inline' : ''}>Install</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Install Crossover on iOS"
          className={`${
            compact ? 'min-h-[44px] px-3 text-xs' : 'min-h-[44px] px-3.5 text-xs'
          } rounded-full border inline-flex items-center gap-1.5 font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47] ${baseClass}`}
        >
          <Download className="w-3.5 h-3.5 text-[#E06C47] shrink-0" />
          <span className={compact ? 'hidden sm:inline' : ''}>Install</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-[#0D0D11] border border-white/15 p-6 text-white shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <h3 id="ios-install-title" className="font-jakarta font-bold text-lg">
                  Install on iPhone or iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="min-h-[44px] min-w-[44px] rounded-full border border-white/15 flex items-center justify-center text-[#B3B3B3] hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-sm text-[#D4D4D8] space-y-2 leading-relaxed">
                <li className="flex items-center gap-2">
                  <span className="font-mono-handle text-xs text-[#E06C47]">01</span>
                  <span>
                    Tap <Share className="inline w-3.5 h-3.5 mx-0.5 text-white" />{' '}
                    <strong className="text-white">Share</strong> in the Safari toolbar.
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="font-mono-handle text-xs text-[#E06C47]">02</span>
                  <span>
                    Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-full bg-[#E06C47] hover:bg-[#ea7d5a] text-sm font-jakarta font-semibold text-[#0A0A0B]"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
