import { useState } from 'react';
import { Crosshair, Gamepad2, LayoutGrid, RotateCcw, Sliders, Volume2, X } from 'lucide-react';
import {
  cloneHudLayout,
  DEFAULT_GAME_SETTINGS,
  HUD_LAYOUT_PRESETS,
  type CrosshairStyle,
  type FireButtonStyle,
  type GameSettings,
  type HitSoundStyle,
  type ShakeLevel,
} from '../types/game';

interface SettingsDrawerProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onOpenHudEditor: () => void;
  onClose: () => void;
}

const CROSSHAIR_STYLES: Array<{ id: CrosshairStyle; label: string }> = [
  { id: 'cross', label: 'Cross' },
  { id: 'dot', label: 'Dot' },
  { id: 'chevron', label: 'Chevron' },
  { id: 'circle', label: 'Circle' },
];

const FIRE_STYLES: Array<{ id: FireButtonStyle; label: string }> = [
  { id: 'bullet', label: 'Normal' },
  { id: 'tactical', label: 'Tactical' },
  { id: 'trigger', label: 'Trigger' },
  { id: 'core', label: 'Orb' },
];

const HIT_SOUNDS: Array<{ id: HitSoundStyle; label: string }> = [
  { id: 'crisp', label: 'Crisp' },
  { id: 'arcade', label: 'Arcade' },
  { id: 'heavy', label: 'Heavy' },
];

const CROSSHAIR_COLORS = ['#22d3ee', '#4ade80', '#facc15', '#fb923c', '#f43f5e', '#f8fafc'];

const SHAKE_LEVELS: Array<{ id: ShakeLevel; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'low', label: 'Low' },
  { id: 'full', label: 'Full' },
];

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  suffix = 'x',
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-200 font-medium">{label}</span>
        <span className="font-mono-tech font-bold text-cyan-300 tabular-nums">
          {suffix === '%' ? `${Math.round(value * 100)}%` : `${value.toFixed(suffix === '°' ? 0 : 2)}${suffix}`}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full h-2 rounded-lg appearance-none bg-slate-800 accent-cyan-400 cursor-pointer"
      />
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-3 py-2.5 text-left border-b border-slate-800/70 last:border-b-0"
    >
      <div className="min-w-0">
        <div className="text-sm font-medium text-slate-100">{label}</div>
        {description && <div className="text-[11px] text-slate-400">{description}</div>}
      </div>
      <div
        className={`w-11 h-6 rounded-full relative transition-colors shrink-0 ${
          checked ? 'bg-cyan-400' : 'bg-slate-700'
        }`}
      >
        <div
          className={`w-5 h-5 rounded-full bg-slate-950 absolute top-0.5 transition-transform ${
            checked ? 'translate-x-[22px]' : 'translate-x-0.5'
          }`}
        />
      </div>
    </button>
  );
}

export function SettingsDrawer({ settings, onChange, onOpenHudEditor, onClose }: SettingsDrawerProps) {
  const [tab, setTab] = useState<'controls' | 'hud' | 'gameplay' | 'av'>('controls');

  const update = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/78 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md max-h-[88vh] rounded-t-3xl sm:rounded-2xl bg-[#070d1e] border border-cyan-500/35 flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2 font-display text-lg font-bold tracking-wider text-cyan-300">
            <Sliders className="w-5 h-5" />
            Settings & HUD
          </div>
          <button
            onClick={onClose}
            aria-label="Close Settings"
            className="min-h-[40px] min-w-[40px] rounded-lg bg-slate-900 border border-slate-700 text-slate-200 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab bar */}
        <div className="grid grid-cols-4 gap-1 px-3 py-2 bg-slate-950/70 border-b border-slate-800">
          {[
            { id: 'controls' as const, label: 'Aim', icon: Gamepad2 },
            { id: 'hud' as const, label: 'HUD', icon: LayoutGrid },
            { id: 'gameplay' as const, label: 'Optics', icon: Crosshair },
            { id: 'av' as const, label: 'Audio', icon: Volume2 },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`min-h-[38px] rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                  active
                    ? 'bg-cyan-500/20 border border-cyan-400 text-cyan-200'
                    : 'bg-slate-900 border border-transparent text-slate-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {tab === 'controls' && (
            <>
              <SliderRow
                label="Touch Aim Sensitivity"
                value={settings.touchSensitivity}
                min={0.25}
                max={2.5}
                step={0.05}
                onChange={(v) => update('touchSensitivity', v)}
              />
              <SliderRow
                label="ADS Zoom Sensitivity"
                value={settings.adsSensitivity}
                min={0.25}
                max={1.25}
                step={0.05}
                onChange={(v) => update('adsSensitivity', v)}
              />
              <SliderRow
                label="Sniper 8X Scope Sensitivity"
                value={settings.scopeSensitivity}
                min={0.2}
                max={1.0}
                step={0.05}
                onChange={(v) => update('scopeSensitivity', v)}
              />
              <SliderRow
                label="Gyroscope Sensitivity"
                value={settings.gyroSensitivity}
                min={0.25}
                max={2.5}
                step={0.05}
                onChange={(v) => update('gyroSensitivity', v)}
              />
              <div className="pt-1">
                <ToggleRow
                  label="Aim While Firing"
                  description="Slide thumb on the FIRE button to track targets while shooting"
                  checked={settings.fireDragAim}
                  onChange={(v) => update('fireDragAim', v)}
                />
                <ToggleRow
                  label="Virtual Move Stick (Desk Test)"
                  description="Off by default — walk physically with your phone GPS"
                  checked={settings.showMoveStick}
                  onChange={(v) => update('showMoveStick', v)}
                />
                <ToggleRow
                  label="Gyroscope Aim"
                  description="Tilt your phone to fine-tune weapon aim"
                  checked={settings.gyroEnabled}
                  onChange={(v) => update('gyroEnabled', v)}
                />
                <ToggleRow
                  label="Invert Vertical (Y) Look"
                  checked={settings.invertY}
                  onChange={(v) => update('invertY', v)}
                />
                <ToggleRow
                  label="Aim Assist Magnetism"
                  description="Subtle hit cone assist on mobile thumbs"
                  checked={settings.aimAssist}
                  onChange={(v) => update('aimAssist', v)}
                />
                <ToggleRow
                  label="Left-Handed Weapon Side"
                  description="Moves 3D gun & shell ejection to the left side"
                  checked={settings.leftHanded}
                  onChange={(v) => update('leftHanded', v)}
                />
              </div>
            </>
          )}

          {tab === 'hud' && (
            <>
              <button
                onClick={() => {
                  onClose();
                  onOpenHudEditor();
                }}
                className="w-full min-h-[50px] rounded-xl bg-cyan-400 text-slate-950 font-display font-bold text-sm tracking-wider flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(34,211,238,0.45)] active:scale-95 transition-transform"
              >
                <LayoutGrid className="w-4 h-4" />
                CUSTOMIZE BUTTON POSITIONS
              </button>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-200">Quick Layout Presets</div>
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
                      onClick={() => update('hudLayout', cloneHudLayout(HUD_LAYOUT_PRESETS[key]))}
                      className="min-h-[38px] rounded-lg bg-slate-900 border border-slate-700 hover:border-cyan-400 text-[11px] font-semibold text-slate-200 active:scale-95 transition-transform"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-200">Fire Button Design</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {FIRE_STYLES.map((fs) => (
                    <button
                      key={fs.id}
                      onClick={() => update('fireButtonStyle', fs.id)}
                      className={`min-h-[40px] rounded-lg text-xs font-semibold border ${
                        settings.fireButtonStyle === fs.id
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      {fs.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-1">
                <ToggleRow
                  label="Visual Bullet Magazine Strip"
                  description="Shows glowing individual bullet pips next to ammo count"
                  checked={settings.showBulletStrip}
                  onChange={(v) => update('showBulletStrip', v)}
                />
                <ToggleRow
                  label="Virtual Move Stick (Desk Test)"
                  description="Optional thumbstick when playing without walking"
                  checked={settings.showMoveStick}
                  onChange={(v) => update('showMoveStick', v)}
                />
              </div>
            </>
          )}

          {tab === 'gameplay' && (
            <>
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-200">Crosshair Style</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {CROSSHAIR_STYLES.map((cs) => (
                    <button
                      key={cs.id}
                      onClick={() => update('crosshairStyle', cs.id)}
                      className={`min-h-[38px] rounded-lg text-xs font-semibold border ${
                        settings.crosshairStyle === cs.id
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      {cs.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-200">Crosshair Color</div>
                <div className="flex items-center gap-2.5">
                  {CROSSHAIR_COLORS.map((c) => (
                    <button
                      key={c}
                      onClick={() => update('crosshairColor', c)}
                      aria-label={`Color ${c}`}
                      className={`w-9 h-9 rounded-full border-2 transition-transform ${
                        settings.crosshairColor === c ? 'border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div className="pt-1">
                <ToggleRow
                  label="ADS Scope Overlay"
                  description="Show sniper lens, holographic sight & reticle frames when zooming"
                  checked={settings.scopeOverlay}
                  onChange={(v) => update('scopeOverlay', v)}
                />
                <ToggleRow
                  label="3D Glowing Bullet Tracers"
                  description="Render visible flying bullet slugs & muzzle sparks"
                  checked={settings.bulletTracers}
                  onChange={(v) => update('bulletTracers', v)}
                />
                <ToggleRow
                  label="Unlock All 6 Guns (Practice)"
                  description="Test every 3D firearm immediately without looting"
                  checked={settings.unlockAllPractice}
                  onChange={(v) => update('unlockAllPractice', v)}
                />
                <ToggleRow
                  label="Auto-Reload Empty Clip"
                  checked={settings.autoReload}
                  onChange={(v) => update('autoReload', v)}
                />
                <ToggleRow
                  label="Auto-Collect Nearby Loot"
                  description="Automatically picks up drops within 15 meters"
                  checked={settings.autoCollect}
                  onChange={(v) => update('autoCollect', v)}
                />
              </div>
            </>
          )}

          {tab === 'av' && (
            <>
              <SliderRow
                label="Master Audio Volume"
                value={settings.masterVolume}
                min={0}
                max={1}
                step={0.05}
                suffix="%"
                onChange={(v) => update('masterVolume', v)}
              />
              <SliderRow
                label="Camera Field of View (FOV)"
                value={settings.fov}
                min={48}
                max={78}
                step={1}
                suffix="°"
                onChange={(v) => update('fov', v)}
              />

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-200">Hitmarker Sound Style</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {HIT_SOUNDS.map((hs) => (
                    <button
                      key={hs.id}
                      onClick={() => update('hitSoundStyle', hs.id)}
                      className={`min-h-[38px] rounded-lg text-xs font-semibold border ${
                        settings.hitSoundStyle === hs.id
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      {hs.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-200">Recoil Screen Shake</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {SHAKE_LEVELS.map((sl) => (
                    <button
                      key={sl.id}
                      onClick={() => update('shakeLevel', sl.id)}
                      className={`min-h-[40px] rounded-lg text-xs font-semibold border ${
                        settings.shakeLevel === sl.id
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      {sl.label}
                    </button>
                  ))}
                </div>
              </div>

              <ToggleRow
                label="Haptic Vibration Feedback"
                description="Tactile recoil, hits, loot, and elimination pulses"
                checked={settings.hapticsEnabled}
                onChange={(v) => update('hapticsEnabled', v)}
              />
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 pb-safe bg-slate-950/85 border-t border-slate-800 flex items-center justify-between gap-3">
          <button
            onClick={() =>
              onChange({
                ...DEFAULT_GAME_SETTINGS,
                hudLayout: cloneHudLayout(HUD_LAYOUT_PRESETS.classic),
              })
            }
            className="min-h-[44px] px-3.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            onClick={onClose}
            className="flex-1 min-h-[44px] rounded-xl bg-cyan-400 text-slate-950 font-display font-bold text-sm tracking-wider"
          >
            DONE
          </button>
        </div>
      </div>
    </div>
  );
}
