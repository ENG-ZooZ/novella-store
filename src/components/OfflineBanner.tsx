import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWA';

export function OfflineBanner() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-4 left-4 right-4 sm:right-auto z-50 pb-safe"
    >
      <div className="inline-flex items-center gap-2.5 px-4 py-2.5 bg-[#211D19] text-[#F5F0E8] border border-[#C6A15B]/70 text-xs shadow-xl max-w-full">
        <WifiOff className="w-4 h-4 text-[#C6A15B] shrink-0" />
        <span>Offline Mode — Live inventory & checkout require a connection.</span>
      </div>
    </div>
  );
}
