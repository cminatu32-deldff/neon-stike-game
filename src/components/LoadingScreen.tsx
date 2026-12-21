import { useEffect, useState } from 'react';

interface LoadingScreenProps {
  onDone: () => void;
}

const STAGES = [
  { at: 0, label: 'CALIBRATING AR OPTICS' },
  { at: 28, label: 'LOADING 3D WEAPON ARMORY' },
  { at: 62, label: 'SYNCING GPS SECTORS' },
  { at: 88, label: 'DEPLOY READY' },
];

export function LoadingScreen({ onDone }: LoadingScreenProps) {
  const [progress, setProgress] = useState(0);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const start = performance.now();
    const durationMs = 1650;
    let rafId = 0;
    let doneTimer: number | null = null;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      // Smooth ease-out curve so it accelerates quickly then lands crisp at 100%
      const eased = 1 - Math.pow(1 - t, 2.4);
      setProgress(Math.round(eased * 100));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setFading(true);
        doneTimer = window.setTimeout(onDone, 320);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      if (doneTimer) window.clearTimeout(doneTimer);
    };
  }, [onDone]);

  const stageLabel =
    [...STAGES].reverse().find((s) => progress >= s.at)?.label ?? STAGES[0].label;

  const handleSkip = () => {
    if (fading) return;
    setProgress(100);
    setFading(true);
    window.setTimeout(onDone, 220);
  };

  return (
    <div
      onClick={handleSkip}
      className={`fixed inset-0 z-[90] flex flex-col items-center justify-between bg-[#050814] pt-safe pb-safe px-6 transition-opacity duration-300 select-none ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle animated tactical background grid */}
      <div
        className="fixed inset-0 pointer-events-none opacity-25"
        style={{
          backgroundImage:
            'linear-gradient(rgba(34,211,238,0.16) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.16) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
          maskImage: 'radial-gradient(circle at 50% 48%, black 18%, transparent 74%)',
        }}
      />

      {/* Top viewfinder brackets */}
      <div className="fixed inset-4 pointer-events-none opacity-55">
        <div className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-cyan-400" />
        <div className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-rose-400" />
        <div className="absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-cyan-400/70" />
        <div className="absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-rose-400/70" />
      </div>

      {/* Top micro tag */}
      <div className="pt-8 relative z-10 flex items-center gap-2 text-[10px] font-mono-tech tracking-[0.38em] text-cyan-300/80">
        <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
        INITIALIZING
      </div>

      {/* Center dual-ring reticle loader & wordmark (no square app logo) */}
      <div className="relative z-10 flex flex-col items-center gap-7">
        <div className="relative w-32 h-32 flex items-center justify-center">
          {/* Outer rotating segmented ring */}
          <svg
            viewBox="0 0 128 128"
            className="absolute inset-0 w-full h-full animate-[spin_5s_linear_infinite]"
          >
            <circle
              cx="64"
              cy="64"
              r="56"
              fill="none"
              stroke="rgba(34,211,238,0.22)"
              strokeWidth="2"
            />
            <circle
              cx="64"
              cy="64"
              r="56"
              fill="none"
              stroke="#22d3ee"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray="72 280"
            />
            <circle
              cx="64"
              cy="64"
              r="56"
              fill="none"
              stroke="#f43f5e"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray="48 304"
              strokeDashoffset="-176"
            />
          </svg>

          {/* Inner counter-rotating dashed ring */}
          <svg
            viewBox="0 0 128 128"
            className="absolute inset-3 w-[calc(100%-24px)] h-[calc(100%-24px)] animate-[spin_3.2s_linear_infinite_reverse]"
          >
            <circle
              cx="64"
              cy="64"
              r="46"
              fill="none"
              stroke="rgba(248,250,252,0.35)"
              strokeWidth="1.5"
              strokeDasharray="8 10"
            />
          </svg>

          {/* Crosshair ticks + central pulsing energy bolt */}
          <svg viewBox="0 0 64 64" className="w-12 h-12 drop-shadow-[0_0_16px_rgba(34,211,238,0.85)]">
            <line x1="32" y1="4" x2="32" y2="14" stroke="#f8fafc" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="32" y1="50" x2="32" y2="60" stroke="#f8fafc" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="4" y1="32" x2="14" y2="32" stroke="#f8fafc" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="50" y1="32" x2="60" y2="32" stroke="#f8fafc" strokeWidth="2.5" strokeLinecap="round" />
            <path
              d="M35 18L24 34h8l-3 12 11-16h-8l3-12Z"
              fill="#22d3ee"
              stroke="#e0f2fe"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <div className="flex flex-col items-center text-center leading-none">
          <div className="font-display font-bold text-[38px] sm:text-[46px] tracking-[0.14em] bg-gradient-to-r from-cyan-300 via-white to-rose-400 bg-clip-text text-transparent drop-shadow-[0_0_24px_rgba(34,211,238,0.45)]">
            NEON STRIKE
          </div>
          <div className="flex items-center gap-3 mt-2">
            <span className="w-8 h-[1px] bg-cyan-400/60" />
            <span className="font-mono-tech font-bold text-[11px] tracking-[0.44em] text-slate-200">
              GO
            </span>
            <span className="w-8 h-[1px] bg-rose-400/60" />
          </div>
        </div>
      </div>

      {/* Bottom progress bar */}
      <div className="relative z-10 w-full max-w-xs pb-8 flex flex-col gap-2.5">
        <div className="flex items-center justify-between text-[10px] font-mono-tech tracking-wider">
          <span className="text-slate-300">{stageLabel}</span>
          <span className="text-cyan-300 font-bold tabular-nums">{progress}%</span>
        </div>
        <div className="w-full h-2 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-300 to-rose-400 transition-[width] duration-75 shadow-[0_0_16px_rgba(34,211,238,0.75)]"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="text-center text-[9.5px] font-mono-tech tracking-[0.22em] text-slate-500 pt-0.5">
          TAP ANYWHERE TO SKIP
        </div>
      </div>
    </div>
  );
}
