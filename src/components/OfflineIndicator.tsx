import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[70] px-3 py-1.5 rounded-lg bg-amber-950/95 border border-amber-400/80 text-amber-200 text-[11px] font-mono-tech font-bold flex items-center gap-1.5 shadow-lg">
      <WifiOff className="w-3.5 h-3.5" />
      OFFLINE MODE
    </div>
  );
}
