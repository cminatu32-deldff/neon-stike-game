import { useRef, useState } from 'react';
import {
  Check,
  Crosshair,
  Eye,
  Grid3X3,
  Move,
  Radar,
  RotateCcw,
  RotateCw,
  Sparkles,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  cloneHudLayout,
  HUD_CONTROL_LABELS,
  HUD_LAYOUT_PRESETS,
  type HudControlId,
  type HudLayoutMap,
} from '../types/game';

interface HudEditorProps {
  layout: HudLayoutMap;
  onSave: (layout: HudLayoutMap) => void;
  onClose: () => void;
}

const CONTROL_IDS: HudControlId[] = ['fire', 'ads', 'reload', 'dash', 'emp', 'joystick', 'inspect', 'radar'];

function ControlBadgeIcon({ id }: { id: HudControlId }) {
  switch (id) {
    case 'fire':
      return <Sparkles className="w-5 h-5" />;
    case 'ads':
      return <Crosshair className="w-4 h-4" />;
    case 'reload':
      return <RotateCw className="w-4 h-4" />;
    case 'dash':
      return <Wind className="w-4 h-4" />;
    case 'emp':
      return <Zap className="w-4 h-4" />;
    case 'joystick':
      return <Move className="w-5 h-5" />;
    case 'inspect':
      return <Eye className="w-3.5 h-3.5" />;
    case 'radar':
      return <Radar className="w-5 h-5" />;
  }
}

function controlSizePx(id: HudControlId): string {
  switch (id) {
    case 'fire':
      return 'w-[84px] h-[84px]';
    case 'joystick':
      return 'w-[104px] h-[104px]';
    case 'radar':
      return 'w-[82px] h-[82px]';
    case 'ads':
    case 'reload':
      return 'w-[56px] h-[56px]';
    case 'dash':
    case 'emp':
      return 'w-[50px] h-[50px]';
    case 'inspect':
      return 'w-[46px] h-[34px] rounded-lg';
  }
}

export function HudEditor({ layout, onSave, onClose }: HudEditorProps) {
  const [draft, setDraft] = useState<HudLayoutMap>(() => cloneHudLayout(layout));
  const [selected, setSelected] = useState<HudControlId>('fire');
  const [snapGrid, setSnapGrid] = useState(true);
  const draggingRef = useRef<{ id: HudControlId; pointerId: number } | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const selectedCfg = draft[selected];

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    let x = ((e.clientX - rect.left) / rect.width) * 100;
    let y = ((e.clientY - rect.top) / rect.height) * 100;
    if (snapGrid) {
      x = Math.round(x / 2) * 2;
      y = Math.round(y / 2) * 2;
    }
    x = Math.max(7, Math.min(93, x));
    y = Math.max(8, Math.min(92, y));
    setDraft((prev) => ({
      ...prev,
      [drag.id]: { ...prev[drag.id], x, y },
    }));
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
  };

  const applyPreset = (name: keyof typeof HUD_LAYOUT_PRESETS) => {
    setDraft(cloneHudLayout(HUD_LAYOUT_PRESETS[name]));
  };

  return (
    <div
      ref={canvasRef}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="fixed inset-0 z-[60] bg-[#040914]/92 overflow-hidden select-none touch-none"
      style={
        snapGrid
          ? {
              backgroundImage:
                'linear-gradient(to right, rgba(34,211,238,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.08) 1px, transparent 1px)',
              backgroundSize: '10% 10%',
            }
          : undefined
      }
    >
      {/* Center crosshair reference */}
      <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none opacity-40">
        <Crosshair className="w-12 h-12 text-cyan-400" />
      </div>

      {/* Draggable HUD controls */}
      {CONTROL_IDS.map((id) => {
        const cfg = draft[id];
        const isSel = selected === id;
        const sizeClass = controlSizePx(id);
        return (
          <div
            key={id}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              setSelected(id);
              draggingRef.current = { id, pointerId: e.pointerId };
            }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center border-2 cursor-grab active:cursor-grabbing ${
              id === 'inspect' ? 'rounded-xl' : 'rounded-full'
            } ${sizeClass} ${
              isSel
                ? 'bg-cyan-400/25 border-cyan-300 text-white shadow-[0_0_20px_rgba(34,211,238,0.65)] z-20'
                : 'bg-slate-900/75 border-slate-500/80 text-slate-200 z-10'
            }`}
            style={{
              left: `${cfg.x}%`,
              top: `${cfg.y}%`,
              transform: `translate(-50%, -50%) scale(${cfg.scale})`,
              opacity: cfg.opacity,
            }}
          >
            <ControlBadgeIcon id={id} />
            <span className="text-[8.5px] font-mono-tech font-bold tracking-wider mt-0.5 leading-none">
              {HUD_CONTROL_LABELS[id]}
            </span>
          </div>
        );
      })}

      {/* Floating top inspector bar */}
      <div className="fixed top-3 left-3 right-3 pt-safe z-30 flex flex-col gap-2 max-w-md mx-auto">
        <div className="px-3.5 py-2.5 rounded-2xl bg-slate-950/94 border border-cyan-500/40 shadow-2xl space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="font-display font-bold text-sm text-cyan-300 tracking-wider leading-tight">
                HUD LAYOUT EDITOR
              </div>
              <div className="text-[10px] font-mono-tech text-slate-400">
                Drag any button · Selected: <span className="text-white">{HUD_CONTROL_LABELS[selected]}</span>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setSnapGrid((s) => !s)}
                className={`min-h-[34px] px-2 rounded-lg text-[10px] font-mono-tech font-bold border flex items-center gap-1 ${
                  snapGrid
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                <Grid3X3 className="w-3.5 h-3.5" />
                SNAP
              </button>
              <button
                onClick={onClose}
                className="min-h-[34px] min-w-[34px] rounded-lg bg-slate-900 border border-slate-700 text-slate-300 flex items-center justify-center"
                aria-label="Cancel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Presets */}
          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                ['classic', 'Classic'],
                ['claw', '4-Finger'],
                ['lefty', 'Lefty'],
                ['minimal', 'Minimal'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => applyPreset(key)}
                className="min-h-[32px] rounded-lg bg-slate-900 border border-slate-700/80 hover:border-cyan-400 text-[10px] font-semibold text-slate-200 active:scale-95 transition-transform"
              >
                {label}
              </button>
            ))}
          </div>

          {/* Scale & Opacity sliders for selected button */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-0.5">
              <div className="flex justify-between text-[10px] font-mono-tech">
                <span className="text-slate-400">SIZE</span>
                <span className="text-cyan-300">{Math.round(selectedCfg.scale * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.65}
                max={1.45}
                step={0.05}
                value={selectedCfg.scale}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    [selected]: { ...prev[selected], scale: parseFloat(e.target.value) },
                  }))
                }
                className="w-full h-1.5 rounded-lg appearance-none bg-slate-800 accent-cyan-400"
              />
            </div>

            <div className="space-y-0.5">
              <div className="flex justify-between text-[10px] font-mono-tech">
                <span className="text-slate-400">OPACITY</span>
                <span className="text-cyan-300">{Math.round(selectedCfg.opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.35}
                max={1}
                step={0.05}
                value={selectedCfg.opacity}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    [selected]: { ...prev[selected], opacity: parseFloat(e.target.value) },
                  }))
                }
                className="w-full h-1.5 rounded-lg appearance-none bg-slate-800 accent-cyan-400"
              />
            </div>
          </div>

          {/* Save & Reset buttons */}
          <div className="flex gap-2">
            <button
              onClick={() => applyPreset('classic')}
              className="min-h-[40px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <button
              onClick={() => onSave(draft)}
              className="flex-1 min-h-[40px] rounded-xl bg-cyan-400 text-slate-950 font-display font-bold text-xs tracking-wider flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              SAVE LAYOUT
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
