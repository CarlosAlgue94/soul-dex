import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface OfflineIndicatorProps {
  hasMiniPlayer?: boolean;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({
  hasMiniPlayer = false,
}) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className={`fixed left-4 z-50 flex items-center gap-2 rounded-lg border border-[#C89B54]/40 bg-[#151311]/95 px-3 py-2 text-xs font-medium text-[#EDE7DC] shadow-xl backdrop-blur-md ${
        hasMiniPlayer ? 'bottom-32 md:bottom-24' : 'bottom-20 md:bottom-5'
      }`}
    >
      <WifiOff className="h-3.5 w-3.5 text-[#C89B54]" aria-hidden="true" />
      <span>Modo sin conexión activo · Audio y datos locales</span>
    </div>
  );
};
