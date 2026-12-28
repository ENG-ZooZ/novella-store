import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWA';

interface Props {
  variant?: 'light' | 'dark';
  fullWidth?: boolean;
  onAction?: () => void;
}

export function PWAInstallButton({ variant = 'light', fullWidth = false, onAction }: Props) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const baseClass =
    variant === 'dark'
      ? 'border-[#C6A15B]/60 text-[#F5F0E8] hover:bg-[#C6A15B] hover:text-[#211D19]'
      : 'border-[#211D19] text-[#211D19] hover:bg-[#211D19] hover:text-[#FFFFFF]';

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
          onAction?.();
        }}
        className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 border text-xs tracking-[0.14em] uppercase font-medium transition-colors whitespace-nowrap ${baseClass} ${
          fullWidth ? 'w-full' : ''
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 border text-xs tracking-[0.14em] uppercase font-medium transition-colors whitespace-nowrap ${baseClass} ${
            fullWidth ? 'w-full' : ''
          }`}
        >
          <Share className="w-4 h-4 shrink-0" />
          <span>Add to Home Screen</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 pb-safe">
            <div
              className="fixed inset-0 bg-[#211D19]/60"
              onClick={() => setShowIOSGuide(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 w-full max-w-sm bg-[#F5F0E8] text-[#211D19] border border-[#C7B49D] p-6 space-y-4 shadow-2xl">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] tracking-[0.2em] uppercase text-[#C6A15B]">iPhone & iPad</p>
                  <h3 className="font-display text-xl text-[#211D19] mt-1">
                    Add NOVELLA to Home Screen
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close instructions"
                  className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center text-[#82796F] hover:text-[#211D19]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="text-sm text-[#211D19]/85 space-y-2.5 list-decimal list-inside leading-relaxed">
                <li>
                  Tap the <strong>Share</strong> button in the Safari toolbar.
                </li>
                <li>
                  Scroll down and select <strong>Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong>Add</strong> to launch NOVELLA in standalone mode.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] bg-[#211D19] text-[#FFFFFF] text-xs tracking-[0.16em] uppercase font-medium"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
