import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={() => void install()}
        className={`flex items-center justify-center gap-1.5 rounded-xl bg-slate-900/90 border border-emerald-400/60 text-emerald-300 font-display font-bold tracking-wider active:scale-95 transition-transform ${
          compact ? 'min-h-[36px] px-2.5 text-[10px]' : 'min-h-[42px] px-3.5 text-xs'
        }`}
      >
        <Download className="w-3.5 h-3.5" />
        INSTALL APP
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className={`flex items-center justify-center gap-1.5 rounded-xl bg-slate-900/90 border border-emerald-400/60 text-emerald-300 font-display font-bold tracking-wider active:scale-95 transition-transform ${
            compact ? 'min-h-[36px] px-2.5 text-[10px]' : 'min-h-[42px] px-3.5 text-xs'
          }`}
        >
          <Download className="w-3.5 h-3.5" />
          ADD APP
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[70] bg-black/80 flex items-center justify-center p-4 pointer-events-auto">
            <div className="w-full max-w-xs rounded-2xl bg-[#070d1e] border border-cyan-500/40 p-5 space-y-3 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold tracking-wider text-cyan-300">
                  Install on iPhone / iPad
                </h3>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="w-8 h-8 rounded-lg bg-slate-900 text-slate-300 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                1. Tap the <Share className="w-3.5 h-3.5 inline mx-0.5 text-cyan-300" /> <strong>Share</strong> button in Safari.
                <br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[42px] rounded-xl bg-cyan-400 text-slate-950 font-display font-bold text-xs tracking-wider"
              >
                GOT IT
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
