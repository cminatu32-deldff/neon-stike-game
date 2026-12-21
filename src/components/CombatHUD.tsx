import { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Eye,
  EyeOff,
  Flame,
  LayoutGrid,
  Lock,
  Map as MapIcon,
  Package,
  RotateCw,
  ShieldAlert,
  Sliders,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import type {
  CrosshairStyle,
  FireButtonStyle,
  FloatingDamage,
  GameSettings,
  KillFeedItem,
  LootNode,
  PlayerState,
  RoomSnapshot,
  WeaponAmmo,
  WeaponId,
} from '../types/game';
import {
  angleDiffDegrees,
  bearingDegrees,
  formatTime,
  haversineDistance,
  LOOT_META,
  WEAPON_ORDER,
  WEAPONS,
} from '../types/game';
import { MiniRadar } from './MiniRadar';

interface CombatHUDProps {
  room: RoomSnapshot;
  me: PlayerState;
  myLocation: { lat: number; lng: number };
  myHeading: number;
  timeLeftSec: number;
  ownedWeapons: WeaponId[];
  activeWeapon: WeaponId;
  ammo: Record<WeaponId, WeaponAmmo>;
  reloading: boolean;
  reloadProgress: number; // 0..1
  isAds: boolean;
  settings: GameSettings;
  muted: boolean;
  simulatorMode: boolean;
  colorLock: { locked: boolean; isCrit: boolean; color: 'red' | 'blue' | null };
  floatingDamages: FloatingDamage[];
  hitmarkerKey: number;
  hitmarkerCrit: boolean;
  damageFlashKey: number;
  hitDirDeg: number | null;
  empWaveKey: number;
  dashWaveKey: number;
  dashCooldownFrac: number;
  shakeClass: string;
  toast: { id: number; text: string; color: string } | null;
  nearestLoot: { node: LootNode; distance: number } | null;
  currentSectorName?: string | null;
  nextAirdropSec?: number | null;
  arLootBeacons?: Array<{
    id: string;
    label: string;
    color: string;
    distance: number;
    side: 'left' | 'right' | 'center';
    kind: 'health' | 'weapon' | 'airdrop';
  }>;
  arPlayerMarkers?: Array<{
    id: string;
    name: string;
    team: PlayerState['team'];
    isEnemy: boolean;
    distance: number;
    diffDeg: number;
    hpPct: number;
    isLocked: boolean;
    isCrit: boolean;
  }>;
  lockedEnemy?: { name: string; distance: number; isCrit: boolean } | null;
  gpsMode?: 'gps' | 'joystick';
  respawnLeftSec: number;
  onSelectWeapon: (w: WeaponId) => void;
  onFireStart: () => void;
  onFireEnd: () => void;
  onFireAimDrag: (dx: number, dy: number) => void;
  onJoystickMove: (eastDelta: number, northDelta: number) => void;
  onToggleAds: () => void;
  onInspect: () => void;
  onReload: () => void;
  onEmpPulse: () => void;
  onDash: () => void;
  onCollectLoot: (lootId: string) => void;
  onOpenMap: () => void;
  onOpenSettings: () => void;
  onOpenHudEditor: () => void;
  onToggleSim: () => void;
  onToggleMute: () => void;
}

const COMPASS_POINTS = [
  { deg: 0, label: 'N' },
  { deg: 45, label: 'NE' },
  { deg: 90, label: 'E' },
  { deg: 135, label: 'SE' },
  { deg: 180, label: 'S' },
  { deg: 225, label: 'SW' },
  { deg: 270, label: 'W' },
  { deg: 315, label: 'NW' },
];

function CustomCrosshair({ style, color, isAds }: { style: CrosshairStyle; color: string; isAds: boolean }) {
  const scale = isAds ? 0.72 : 1;
  if (style === 'dot') {
    return (
      <div
        className="w-2.5 h-2.5 rounded-full shadow-[0_0_8px_rgba(0,0,0,0.8)]"
        style={{ backgroundColor: color, transform: `scale(${scale})` }}
      />
    );
  }
  if (style === 'chevron') {
    return (
      <svg viewBox="0 0 36 36" className="w-10 h-10" style={{ transform: `scale(${scale})` }}>
        <path d="M10 21 L18 14 L26 21" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="18" cy="18" r="1.8" fill={color} />
      </svg>
    );
  }
  if (style === 'circle') {
    return (
      <svg viewBox="0 0 40 40" className="w-11 h-11" style={{ transform: `scale(${scale})` }}>
        <circle cx="20" cy="20" r="12" fill="none" stroke={color} strokeWidth="1.8" />
        <circle cx="20" cy="20" r="2" fill={color} />
      </svg>
    );
  }
  return <Crosshair className="w-11 h-11" style={{ color, opacity: 0.88, transform: `scale(${scale})` }} strokeWidth={1.6} />;
}

/** Realistic ADS Optic / Scope Overlay tailored to each weapon class */
function ScopeOverlay({ weaponId, color, isLocked, isCrit }: { weaponId: WeaponId; color: string; isLocked: boolean; isCrit: boolean }) {
  const reticleColor = isLocked ? (isCrit ? '#facc15' : '#f43f5e') : color;

  if (weaponId === 'rail_sniper') {
    return (
      <div className="fixed inset-0 z-[15] pointer-events-none flex items-center justify-center">
        {/* Dark circular telescopic aperture mask */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at center, transparent 36%, rgba(2,6,18,0.88) 43%, rgba(0,0,0,0.98) 54%)',
          }}
        />
        <svg viewBox="0 0 400 400" className="relative w-[min(88vw,420px)] h-[min(88vw,420px)]">
          {/* Outer optical bezel */}
          <circle cx="200" cy="200" r="176" fill="none" stroke="#0f172a" strokeWidth="14" />
          <circle cx="200" cy="200" r="170" fill="none" stroke={color} strokeOpacity="0.6" strokeWidth="1.8" />
          <circle cx="200" cy="200" r="160" fill="none" stroke="rgba(148,163,184,0.28)" strokeWidth="1" strokeDasharray="3 7" />

          {/* Mil-dot crosshairs */}
          <line x1="30" y1="200" x2="184" y2="200" stroke="#e2e8f0" strokeOpacity="0.7" strokeWidth="1.4" />
          <line x1="216" y1="200" x2="370" y2="200" stroke="#e2e8f0" strokeOpacity="0.7" strokeWidth="1.4" />
          <line x1="200" y1="30" x2="200" y2="184" stroke="#e2e8f0" strokeOpacity="0.7" strokeWidth="1.4" />
          <line x1="200" y1="216" x2="200" y2="370" stroke="#e2e8f0" strokeOpacity="0.7" strokeWidth="1.4" />

          {/* Windage & elevation ticks */}
          {[70, 95, 120, 145, 255, 280, 305, 330].map((v) => (
            <g key={v} stroke="#cbd5e1" strokeOpacity="0.68" strokeWidth="1.2">
              <line x1={v} y1="194" x2={v} y2="206" />
              <line x1="194" y1={v} x2="206" y2={v} />
            </g>
          ))}
          {/* Illuminated stadia & center dot */}
          <circle cx="200" cy="200" r="16" fill="none" stroke={reticleColor} strokeWidth="1.3" strokeOpacity="0.75" />
          <circle cx="200" cy="200" r="3" fill={reticleColor} />

          {/* Telemetry text */}
          <text x="200" y="68" textAnchor="middle" fill={color} fontSize="11" fontFamily="JetBrains Mono" fontWeight="700" letterSpacing="2">
            8X RAIL OPTIC
          </text>
          <text x="200" y="340" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontFamily="JetBrains Mono">
            {isLocked ? (isCrit ? 'TARGET: CRIT LOCK' : 'TARGET: LOCKED') : 'ZERO: 100M'}
          </text>
        </svg>
      </div>
    );
  }

  if (weaponId === 'assault_rifle' || weaponId === 'burst_smg') {
    return (
      <div className="fixed inset-0 z-[15] pointer-events-none flex items-center justify-center">
        <div
          className="absolute inset-0"
          style={{
            background: 'radial-gradient(circle at center, transparent 34%, rgba(2,6,18,0.42) 100%)',
          }}
        />
        <svg viewBox="0 0 260 220" className="relative w-[min(64vw,270px)] h-[min(54vw,226px)]">
          {/* Holographic sight housing */}
          <rect
            x="18"
            y="18"
            width="224"
            height="184"
            rx="28"
            fill="none"
            stroke="rgba(15,23,42,0.85)"
            strokeWidth="12"
          />
          <rect
            x="24"
            y="24"
            width="212"
            height="172"
            rx="24"
            fill="none"
            stroke={color}
            strokeOpacity="0.5"
            strokeWidth="1.6"
          />
          {/* Corner brackets */}
          <path d="M90 110 H108 M152 110 H170 M130 76 V92 M130 128 V144" stroke={reticleColor} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="130" cy="110" r="24" fill="none" stroke={reticleColor} strokeWidth="1.6" strokeDasharray="10 8" strokeOpacity="0.85" />
          <circle cx="130" cy="110" r="2.8" fill={reticleColor} />
        </svg>
      </div>
    );
  }

  if (weaponId === 'scatter_shotgun') {
    return (
      <div className="fixed inset-0 z-[15] pointer-events-none flex items-center justify-center">
        <svg viewBox="0 0 200 200" className="w-[180px] h-[180px]">
          <circle cx="100" cy="100" r="56" fill="none" stroke={reticleColor} strokeWidth="2.4" strokeDasharray="24 14" strokeOpacity="0.8" />
          <circle cx="100" cy="100" r="4" fill={reticleColor} />
          <path d="M100 32 V50 M100 150 V168 M32 100 H50 M150 100 H168" stroke={reticleColor} strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  if (weaponId === 'plasma_cannon') {
    return (
      <div className="fixed inset-0 z-[15] pointer-events-none flex items-center justify-center">
        <svg viewBox="0 0 220 220" className="w-[196px] h-[196px] animate-[spin_9s_linear_infinite]">
          <circle cx="110" cy="110" r="68" fill="none" stroke={reticleColor} strokeWidth="2" strokeDasharray="18 22" strokeOpacity="0.7" />
          <circle cx="110" cy="110" r="44" fill="none" stroke={color} strokeWidth="1.4" strokeDasharray="8 12" strokeOpacity="0.55" />
        </svg>
      </div>
    );
  }

  // pulse_blaster precision red-dot micro-optic
  return (
    <div className="fixed inset-0 z-[15] pointer-events-none flex items-center justify-center">
      <svg viewBox="0 0 180 150" className="w-[176px] h-[146px]">
        <path
          d="M20 130 L20 55 Q20 22 55 22 L125 22 Q160 22 160 55 L160 130"
          fill="none"
          stroke={color}
          strokeOpacity="0.45"
          strokeWidth="2.5"
        />
        <line x1="68" y1="78" x2="82" y2="78" stroke={reticleColor} strokeWidth="1.8" />
        <line x1="98" y1="78" x2="112" y2="78" stroke={reticleColor} strokeWidth="1.8" />
        <circle cx="90" cy="78" r="2.8" fill={reticleColor} />
      </svg>
    </div>
  );
}

/** Classic crisp mobile FPS normal fire emblem (single tilted rifle bullet + subtle muzzle arcs) */
function NormalFireIcon({ className, color = '#ffffff' }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
      {/* Subtle muzzle velocity arcs */}
      <path d="M12 46L20 38" stroke={color} strokeWidth="2.8" strokeLinecap="round" opacity="0.55" />
      <path d="M18 52L25 45" stroke={color} strokeWidth="2.8" strokeLinecap="round" opacity="0.35" />
      {/* Bold clean angled rifle cartridge */}
      <g transform="rotate(45 34 30)">
        <path
          d="M34 9C30 14 27 20 27 27V42H41V27C41 20 38 14 34 9Z"
          fill={color}
        />
        <rect x="27" y="44" width="14" height="5" rx="1.5" fill={color} opacity="0.88" />
        <rect x="25.5" y="50" width="17" height="3.5" rx="1.2" fill={color} opacity="0.72" />
        {/* Crisp tip highlight */}
        <path d="M31.5 26C31.5 21.5 32.6 17.5 34 14.5" stroke="#050814" strokeWidth="2" strokeLinecap="round" opacity="0.28" />
      </g>
    </svg>
  );
}

function FireButtonVisual({
  style,
  color,
  automatic,
}: {
  style: FireButtonStyle;
  color: string;
  automatic: boolean;
}) {
  if (style === 'trigger') {
    return (
      <div
        className="w-[106px] h-[64px] rounded-2xl flex items-center justify-center gap-1.5 border-2 font-display font-bold text-sm tracking-widest text-slate-950"
        style={{
          background: `linear-gradient(135deg, #ffffff 0%, ${color} 72%, #0f172a 145%)`,
          borderColor: 'rgba(255,255,255,0.9)',
          boxShadow: `0 0 22px ${color}66`,
        }}
      >
        <NormalFireIcon className="w-7 h-7" color="#050814" />
        <span>FIRE</span>
      </div>
    );
  }

  if (style === 'tactical') {
    return (
      <div
        className="w-[86px] h-[86px] rounded-full bg-slate-950/72 flex items-center justify-center border-[2.5px] relative backdrop-blur-sm"
        style={{
          borderColor: color,
          boxShadow: `0 0 20px ${color}55, inset 0 0 18px ${color}24`,
        }}
      >
        <Crosshair className="w-10 h-10" style={{ color }} />
      </div>
    );
  }

  if (style === 'core') {
    return (
      <div
        className="w-[86px] h-[86px] rounded-full flex items-center justify-center relative"
        style={{
          background: `radial-gradient(circle at 35% 30%, #ffffff 0%, ${color} 58%, #0e172a 145%)`,
          boxShadow: `0 0 26px ${color}77, inset 0 0 12px rgba(255,255,255,0.48)`,
          border: '3px solid rgba(255,255,255,0.88)',
        }}
      >
        <NormalFireIcon className="w-11 h-11 drop-shadow-sm" color="#050814" />
      </div>
    );
  }

  // Default: clean normal mobile FPS fire button (bold white ring + crisp white bullet icon)
  return (
    <div
      className="w-[88px] h-[88px] rounded-full bg-slate-950/58 backdrop-blur-sm flex items-center justify-center border-[3px] border-white/92 relative"
      style={{
        boxShadow: `0 6px 24px rgba(0,0,0,0.45), 0 0 18px ${color}55, inset 0 0 16px rgba(255,255,255,0.12)`,
      }}
    >
      <NormalFireIcon className="w-12 h-12 drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)]" color="#ffffff" />
      {automatic && (
        <span
          className="absolute bottom-2.5 w-5 h-1 rounded-full"
          style={{ backgroundColor: color, boxShadow: `0 0 8px ${color}` }}
        />
      )}
    </div>
  );
}

/** In-AR Floating Move Joystick allowing simultaneous walk + aim + fire! */
function ARMoveJoystick({
  onMove,
  speedBoost,
}: {
  onMove: (eastDelta: number, northDelta: number) => void;
  speedBoost: boolean;
}) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const vecRef = useRef({ x: 0, y: 0 });
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const step = () => {
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const vx = vecRef.current.x;
      const vy = vecRef.current.y;
      if (Math.hypot(vx, vy) > 0.08) {
        const speed = speedBoost ? 14.5 : 8.4;
        onMove(vx * speed * dt, -vy * speed * dt);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [onMove, speedBoost]);

  const update = (clientX: number, clientY: number) => {
    const base = baseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const maxR = rect.width * 0.36;
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const ox = Math.cos(angle) * clamped;
    const oy = Math.sin(angle) * clamped;
    setOffset({ x: ox, y: oy });
    vecRef.current = { x: ox / maxR, y: oy / maxR };
  };

  const reset = () => {
    pointerIdRef.current = null;
    vecRef.current = { x: 0, y: 0 };
    setOffset({ x: 0, y: 0 });
  };

  return (
    <div
      ref={baseRef}
      onPointerDown={(e) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        pointerIdRef.current = e.pointerId;
        update(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        update(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        reset();
      }}
      onPointerCancel={reset}
      className="relative w-[108px] h-[108px] rounded-full bg-slate-950/60 border-2 border-cyan-400/45 flex items-center justify-center touch-none select-none"
    >
      <div className="w-[74px] h-[74px] rounded-full border border-cyan-400/20 pointer-events-none" />
      <div
        className="w-10 h-10 rounded-full bg-cyan-400/80 border-2 border-white/90 shadow-[0_0_16px_rgba(34,211,238,0.55)] pointer-events-none"
        style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
      />
    </div>
  );
}

export function CombatHUD({
  room,
  me,
  myLocation,
  myHeading,
  timeLeftSec,
  ownedWeapons,
  activeWeapon,
  ammo,
  reloading,
  reloadProgress,
  isAds,
  settings,
  muted,
  simulatorMode,
  colorLock,
  floatingDamages,
  hitmarkerKey,
  hitmarkerCrit,
  damageFlashKey,
  hitDirDeg,
  empWaveKey,
  dashWaveKey,
  dashCooldownFrac,
  shakeClass,
  toast,
  nearestLoot,
  currentSectorName = null,
  nextAirdropSec = null,
  arLootBeacons = [],
  arPlayerMarkers = [],
  lockedEnemy = null,
  gpsMode = 'gps',
  respawnLeftSec,
  onSelectWeapon,
  onFireStart,
  onFireEnd,
  onFireAimDrag,
  onJoystickMove,
  onToggleAds,
  onInspect,
  onReload,
  onEmpPulse,
  onDash,
  onCollectLoot,
  onOpenMap,
  onOpenSettings,
  onOpenHudEditor,
  onToggleSim,
  onToggleMute,
}: CombatHUDProps) {
  const now = Date.now();
  const weaponDef = WEAPONS[activeWeapon];
  const weaponAmmo = ammo[activeWeapon];
  const hpPct = Math.max(0, Math.min(100, (me.hp / me.maxHp) * 100));
  const shieldPct = Math.max(0, Math.min(100, (me.shield / me.maxShield) * 100));
  const lowHp = me.alive && me.hp <= 30;
  const lowAmmo = weaponAmmo.clip <= Math.max(1, Math.floor(weaponDef.clipSize * 0.25));
  const dmgBoostActive = now < me.damageBoostUntil;
  const spdBoostActive = now < me.speedBoostUntil;
  const stealthActive = now < me.stealthUntil;
  const empReady = me.empCharge >= 100;
  const distFromCenter = haversineDistance(room.center, myLocation);
  const outsideZone = distFromCenter > room.settings.arenaRadius;

  const hpBarColor = hpPct > 55 ? '#22c55e' : hpPct > 30 ? '#facc15' : '#ef4444';
  const canCollect = nearestLoot && nearestLoot.distance <= 18;
  const nearestMeta = nearestLoot ? LOOT_META[nearestLoot.node.type] : null;

  const crosshairColor = lockedEnemy
    ? lockedEnemy.isCrit
      ? '#facc15'
      : '#f43f5e'
    : colorLock.locked
      ? colorLock.isCrit
        ? '#facc15'
        : '#f43f5e'
      : settings.crosshairColor || weaponDef.color;

  const compassMarkers = room.loot
    .filter((l) => l.isAirdrop || LOOT_META[l.type].category === 'weapon')
    .slice(0, 4)
    .map((l) => ({
      id: l.id,
      diff: angleDiffDegrees(myHeading, bearingDegrees(myLocation, l)),
      color: LOOT_META[l.type].color,
      label: LOOT_META[l.type].shortLabel,
    }))
    .filter((m) => Math.abs(m.diff) <= 85);

  const feedItems: KillFeedItem[] = room.killFeed.slice(0, 3);
  const layout = settings.hudLayout;

  // Track pointer for drag-to-aim while holding FIRE
  const fireDragRef = useRef<{ pointerId: number; lastX: number; lastY: number } | null>(null);

  const posStyle = (id: keyof typeof layout) => ({
    left: `${layout[id].x}%`,
    top: `${layout[id].y}%`,
    transform: `translate(-50%, -50%) scale(${layout[id].scale})`,
    opacity: layout[id].opacity,
  });

  // Bullet magazine pip strip (up to 20 visible pips)
  const pipTotal = Math.min(20, weaponDef.clipSize);
  const pipFilled = Math.ceil((weaponAmmo.clip / Math.max(1, weaponDef.clipSize)) * pipTotal);

  const reloadRingCirc = 2 * Math.PI * 24;
  const reloadDashOffset = reloading ? reloadRingCirc * (1 - reloadProgress) : 0;

  return (
    <div className={`fixed inset-0 z-10 pointer-events-none overflow-hidden ${shakeClass}`}>
      {/* ADS Optic / Scope Overlay */}
      {isAds && settings.scopeOverlay && (
        <ScopeOverlay
          weaponId={activeWeapon}
          color={weaponDef.color}
          isLocked={colorLock.locked}
          isCrit={colorLock.isCrit}
        />
      )}

      {/* Damage red vignette flash */}
      {damageFlashKey > 0 && (
        <div
          key={damageFlashKey}
          className="fixed inset-0 anim-damage-vignette pointer-events-none"
          style={{ boxShadow: 'inset 0 0 110px 42px rgba(244, 63, 94, 0.88)' }}
        />
      )}

      {/* Low HP pulsing red edge */}
      {lowHp && (
        <div
          className="fixed inset-0 anim-low-hp pointer-events-none"
          style={{ boxShadow: 'inset 0 0 95px 32px rgba(239, 68, 68, 0.85)' }}
        />
      )}

      {/* Active Damage / Speed Overdrive edge aura */}
      {(dmgBoostActive || spdBoostActive) && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: dmgBoostActive
              ? 'inset 0 0 55px 8px rgba(244, 63, 94, 0.45)'
              : 'inset 0 0 55px 8px rgba(34, 211, 238, 0.42)',
          }}
        />
      )}

      {/* EMP Shockwave Ring */}
      {empWaveKey > 0 && (
        <div
          key={empWaveKey}
          className="fixed top-1/2 left-1/2 w-56 h-56 rounded-full border-cyan-300 anim-emp-wave pointer-events-none"
        />
      )}

      {/* Dash speed flash */}
      {dashWaveKey > 0 && (
        <div
          key={dashWaveKey}
          className="fixed inset-0 anim-dash pointer-events-none"
          style={{ boxShadow: 'inset 0 0 70px 18px rgba(34, 211, 238, 0.5)' }}
        />
      )}

      {/* Top Compass Ribbon + Timer + Quick Action Bar */}
      <div className="pt-safe px-3 flex flex-col gap-1.5 relative z-20">
        <div className="relative h-6 mx-auto w-full max-w-[260px] overflow-hidden rounded-full bg-slate-950/65 border border-slate-700/50">
          {COMPASS_POINTS.map((pt) => {
            const diff = angleDiffDegrees(myHeading, pt.deg);
            if (Math.abs(diff) > 85) return null;
            const leftPct = 50 + (diff / 85) * 46;
            return (
              <span
                key={pt.label}
                className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-[9px] font-mono-tech font-bold text-slate-300"
                style={{ left: `${leftPct}%` }}
              >
                {pt.label}
              </span>
            );
          })}
          {compassMarkers.map((m) => {
            const leftPct = 50 + (m.diff / 85) * 46;
            return (
              <span
                key={m.id}
                className="absolute top-1 -translate-x-1/2 w-1.5 h-1.5 rounded-full"
                style={{ left: `${leftPct}%`, backgroundColor: m.color }}
              />
            );
          })}
          {arPlayerMarkers
            .filter((pm) => Math.abs(pm.diffDeg) <= 85)
            .map((pm) => {
              const leftPct = 50 + (pm.diffDeg / 85) * 46;
              const col = pm.team === 'red' ? '#f43f5e' : pm.team === 'blue' ? '#38bdf8' : '#fbbf24';
              return (
                <span
                  key={pm.id}
                  className="absolute bottom-0.5 -translate-x-1/2 w-2 h-2 rounded-full border border-white/80"
                  style={{ left: `${leftPct}%`, backgroundColor: col }}
                />
              );
            })}
          <div className="absolute left-1/2 top-0 bottom-0 -translate-x-1/2 w-[1.5px] bg-cyan-400/80" />
        </div>

        <div className="flex items-start justify-center relative">
          <div className="flex flex-col items-center gap-1 pt-0.5">
            <div className="px-3.5 py-1 rounded-xl bg-slate-950/80 border border-slate-700/70 flex items-center gap-2.5">
              {room.settings.mode === 'tdm' && (
                <span className="font-display font-bold text-base text-rose-400 tabular-nums">
                  {room.scores.red}
                </span>
              )}
              <span className="font-mono-tech font-bold text-sm text-slate-100 tabular-nums px-1">
                {formatTime(timeLeftSec)}
              </span>
              {room.settings.mode === 'tdm' && (
                <span className="font-display font-bold text-base text-sky-400 tabular-nums">
                  {room.scores.blue}
                </span>
              )}
            </div>

            {(currentSectorName || nextAirdropSec !== null || gpsMode === 'gps') && (
              <div className="px-2 py-0.5 rounded-md bg-slate-950/72 border border-slate-800/80 text-[9.5px] font-mono-tech tracking-wider text-slate-300 flex items-center gap-1.5 whitespace-nowrap">
                {gpsMode === 'gps' && (
                  <span className="text-emerald-400 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    GPS
                  </span>
                )}
                {currentSectorName && <span className="text-cyan-300 uppercase">{currentSectorName}</span>}
                {currentSectorName && nextAirdropSec !== null && <span className="text-slate-600">·</span>}
                {nextAirdropSec !== null && (
                  <span className="text-amber-300 tabular-nums">DROP {nextAirdropSec}s</span>
                )}
              </div>
            )}

            {outsideZone && (
              <div className="px-2.5 py-0.5 rounded bg-rose-950/90 border border-rose-500 text-rose-200 text-[10px] font-display font-bold tracking-wider flex items-center gap-1">
                <ShieldAlert className="w-3 h-3" />
                OUT OF ZONE
              </div>
            )}

            {(dmgBoostActive || spdBoostActive || stealthActive) && (
              <div className="flex items-center gap-1.5 text-[10px] font-mono-tech font-bold">
                {dmgBoostActive && (
                  <span className="px-1.5 py-0.5 rounded bg-rose-950/90 border border-rose-400/70 text-rose-300 flex items-center gap-0.5">
                    <Flame className="w-3 h-3" /> DMG
                  </span>
                )}
                {spdBoostActive && (
                  <span className="px-1.5 py-0.5 rounded bg-cyan-950/90 border border-cyan-400/70 text-cyan-300 flex items-center gap-0.5">
                    <Wind className="w-3 h-3" /> SPD
                  </span>
                )}
                {stealthActive && (
                  <span className="px-1.5 py-0.5 rounded bg-violet-950/90 border border-violet-400/70 text-violet-300 flex items-center gap-0.5">
                    <EyeOff className="w-3 h-3" /> CLK
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Right compact utility bar */}
          <div className="absolute right-0 top-0 flex flex-col gap-1 items-end pointer-events-auto">
            <div className="flex gap-1">
              <button
                onClick={onOpenMap}
                aria-label="Open Map"
                className="min-h-[34px] min-w-[34px] rounded-lg bg-slate-950/82 border border-cyan-500/40 text-cyan-300 flex items-center justify-center active:scale-95 transition-transform"
              >
                <MapIcon className="w-4 h-4" />
              </button>
              <button
                onClick={onOpenHudEditor}
                aria-label="Edit HUD Layout"
                className="min-h-[34px] min-w-[34px] rounded-lg bg-slate-950/82 border border-slate-700 text-cyan-200 flex items-center justify-center active:scale-95 transition-transform"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                onClick={onOpenSettings}
                aria-label="Open Settings"
                className="min-h-[34px] min-w-[34px] rounded-lg bg-slate-950/82 border border-slate-700 text-slate-200 flex items-center justify-center active:scale-95 transition-transform"
              >
                <Sliders className="w-4 h-4" />
              </button>
              <button
                onClick={onToggleMute}
                aria-label="Toggle Mute"
                className="min-h-[34px] min-w-[34px] rounded-lg bg-slate-950/82 border border-slate-700 text-slate-200 flex items-center justify-center active:scale-95 transition-transform"
              >
                {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
            <button
              onClick={onToggleSim}
              className={`min-h-[26px] px-2 rounded-md text-[9.5px] font-mono-tech font-bold border active:scale-95 transition-transform ${
                simulatorMode
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-slate-950/82 border-slate-700 text-slate-400'
              }`}
            >
              SIM {simulatorMode ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {feedItems.length > 0 && (
          <div className="flex flex-col items-end gap-1 mt-1 pr-0.5">
            {feedItems.map((kf) => (
              <div
                key={kf.id}
                className="px-2 py-0.5 rounded bg-slate-950/75 border border-slate-800/80 text-[10px] font-mono-tech text-slate-200"
              >
                <span className={kf.killerTeam === 'red' ? 'text-rose-400' : 'text-sky-400'}>
                  {kf.killerName}
                </span>
                <span className="text-slate-500 mx-1">
                  [{kf.weapon === 'emp' ? 'EMP' : WEAPONS[kf.weapon as WeaponId]?.shortName ?? 'DRN'}]
                </span>
                <span className={kf.victimTeam === 'red' ? 'text-rose-300' : 'text-sky-300'}>
                  {kf.victimName}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Custom-Positioned Mini-Radar */}
      <div className="fixed z-20 pointer-events-auto" style={posStyle('radar')}>
        <MiniRadar
          center={room.center}
          arenaRadius={room.settings.arenaRadius}
          myLocation={myLocation}
          myHeading={myHeading}
          myTeam={me.team}
          myId={me.id}
          players={room.players}
          loot={room.loot}
          sectors={room.sectors}
          onClick={onOpenMap}
        />
      </div>

      {/* Custom-Positioned INSPECT Button */}
      <button
        onClick={onInspect}
        style={posStyle('inspect')}
        aria-label="Inspect Weapon"
        className="fixed z-20 pointer-events-auto min-h-[30px] px-2.5 rounded-lg text-[10px] font-mono-tech font-bold border bg-slate-950/82 border-slate-700 text-slate-200 flex items-center gap-1 active:scale-95 transition-transform"
      >
        <Eye className="w-3 h-3" />
        INSPECT
      </button>

      {/* Floating event toast */}
      {toast && (
        <div
          key={toast.id}
          className="fixed top-28 left-1/2 px-4 py-1.5 rounded-xl bg-slate-950/92 border text-xs font-display font-bold tracking-wider whitespace-nowrap anim-toast z-30"
          style={{ borderColor: toast.color, color: toast.color }}
        >
          {toast.text}
        </div>
      )}

      {/* Floating AR directional loot beacons */}
      {arLootBeacons.length > 0 && !isAds && (
        <div className="fixed left-3 right-3 top-[31%] flex flex-col gap-1.5 pointer-events-none z-10">
          {arLootBeacons.map((b) => (
            <div
              key={b.id}
              className={`flex ${
                b.side === 'left' ? 'justify-start' : b.side === 'right' ? 'justify-end' : 'justify-center'
              }`}
            >
              <div
                className="px-2 py-0.5 rounded-md bg-slate-950/78 border text-[10px] font-mono-tech font-bold tracking-wide flex items-center gap-1 tabular-nums"
                style={{ borderColor: `${b.color}88`, color: b.color }}
              >
                {b.side === 'left' && <span>←</span>}
                <span>{b.label}</span>
                <span className="text-slate-300">{Math.round(b.distance)}m</span>
                {b.side === 'right' && <span>→</span>}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Live GPS-Tracked AR Enemy & Teammate Markers along horizon */}
      {arPlayerMarkers.length > 0 && (
        <div className="fixed inset-0 pointer-events-none z-15">
          {arPlayerMarkers.map((pm) => {
            const clampedDiff = Math.max(-52, Math.min(52, pm.diffDeg));
            const leftPct = 50 + (clampedDiff / 52) * 44;
            const offScreen = Math.abs(pm.diffDeg) > 48;
            const col = pm.team === 'red' ? '#f43f5e' : pm.team === 'blue' ? '#38bdf8' : '#fbbf24';
            return (
              <div
                key={pm.id}
                className="fixed top-[45%] -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 transition-[left] duration-100"
                style={{ left: `${leftPct}%` }}
              >
                <div
                  className={`px-2 py-0.5 rounded-md bg-slate-950/82 border text-[9.5px] font-mono-tech font-bold whitespace-nowrap flex items-center gap-1 ${
                    pm.isLocked ? 'scale-110 shadow-[0_0_16px_rgba(244,63,94,0.75)]' : ''
                  }`}
                  style={{
                    borderColor: pm.isLocked ? (pm.isCrit ? '#facc15' : '#f43f5e') : col,
                    color: pm.isLocked ? (pm.isCrit ? '#facc15' : '#fda4af') : col,
                  }}
                >
                  {offScreen && pm.diffDeg < 0 && <span>←</span>}
                  <span>{pm.name}</span>
                  <span className="text-slate-300">{Math.round(pm.distance)}m</span>
                  {offScreen && pm.diffDeg > 0 && <span>→</span>}
                </div>
                {pm.isEnemy && !offScreen && (
                  <div className="w-12 h-1 rounded-full bg-slate-900/90 overflow-hidden border border-white/25">
                    <div className="h-full" style={{ width: `${pm.hpPct}%`, backgroundColor: col }} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Center AR Crosshair & Hitmarkers */}
      <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-20">
        {!(isAds && settings.scopeOverlay && activeWeapon === 'rail_sniper') && (
          <div className="relative w-14 h-14 flex items-center justify-center transition-transform duration-100">
            <CustomCrosshair style={settings.crosshairStyle} color={crosshairColor} isAds={isAds} />
            {(lockedEnemy || colorLock.locked) && (
              <div
                className="absolute -bottom-6 text-[10px] font-mono-tech font-bold tracking-wider whitespace-nowrap px-1.5 py-0.5 rounded bg-slate-950/75"
                style={{
                  color: (lockedEnemy?.isCrit || colorLock.isCrit) ? '#facc15' : '#f43f5e',
                }}
              >
                {lockedEnemy
                  ? `${lockedEnemy.isCrit ? 'CRIT · ' : ''}${lockedEnemy.name} ${Math.round(lockedEnemy.distance)}m`
                  : colorLock.isCrit
                    ? 'CRIT LOCK'
                    : 'LOCKED'}
              </div>
            )}
          </div>
        )}

        {hitmarkerKey > 0 && (
          <svg
            key={hitmarkerKey}
            viewBox="0 0 40 40"
            className="absolute top-1/2 left-1/2 w-12 h-12 anim-hitmarker"
          >
            <g stroke={hitmarkerCrit ? '#facc15' : '#ffffff'} strokeWidth={hitmarkerCrit ? 3.5 : 2.6} strokeLinecap="round">
              <line x1="7" y1="7" x2="15" y2="15" />
              <line x1="33" y1="7" x2="25" y2="15" />
              <line x1="7" y1="33" x2="15" y2="25" />
              <line x1="33" y1="33" x2="25" y2="25" />
            </g>
          </svg>
        )}

        {hitDirDeg !== null && damageFlashKey > 0 && (
          <div
            key={`dir_${damageFlashKey}`}
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-36 h-36 anim-damage-vignette"
            style={{ transform: `translate(-50%, -50%) rotate(${hitDirDeg}deg)` }}
          >
            <div className="mx-auto w-14 h-2 rounded-full bg-rose-500 shadow-[0_0_16px_rgba(244,63,94,0.9)]" />
          </div>
        )}
      </div>

      {/* Floating Damage Numbers */}
      {floatingDamages.map((fd) => (
        <div
          key={fd.id}
          className="fixed anim-float-damage font-display font-bold pointer-events-none z-30 whitespace-nowrap"
          style={{
            left: `${fd.xPercent}%`,
            top: `${fd.yPercent}%`,
            color: fd.color ?? (fd.isCrit ? '#facc15' : '#ffffff'),
            fontSize: fd.isCrit ? '24px' : '18px',
            textShadow: '0 2px 10px rgba(0,0,0,0.85)',
          }}
        >
          {fd.label ?? `-${fd.amount}${fd.isCrit ? ' CRIT!' : ''}`}
        </div>
      ))}

      {/* CUSTOM-POSITIONED CONTROLS (Move Joystick, Fire, ADS, Reload, Dash, EMP) */}
      {settings.showMoveStick && me.alive && (
        <div className="fixed z-20 pointer-events-auto" style={posStyle('joystick')}>
          <ARMoveJoystick onMove={onJoystickMove} speedBoost={spdBoostActive} />
        </div>
      )}

      {/* Custom-Positioned Dedicated RELOAD Button with radial progress ring */}
      <button
        onClick={onReload}
        disabled={reloading || !me.alive}
        style={posStyle('reload')}
        aria-label="Reload Weapon"
        className={`fixed z-20 pointer-events-auto w-[58px] h-[58px] rounded-full bg-slate-950/86 border-2 flex flex-col items-center justify-center active:scale-90 transition-transform ${
          lowAmmo && !reloading
            ? 'border-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.65)] animate-pulse'
            : 'border-slate-500/80'
        }`}
      >
        <svg viewBox="0 0 58 58" className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none">
          <circle
            cx="29"
            cy="29"
            r="24"
            fill="none"
            stroke={reloading ? weaponDef.color : 'transparent'}
            strokeWidth="3.5"
            strokeDasharray={reloadRingCirc}
            strokeDashoffset={reloadDashOffset}
            strokeLinecap="round"
          />
        </svg>
        <RotateCw className={`w-4 h-4 ${reloading ? 'animate-spin text-cyan-300' : lowAmmo ? 'text-amber-300' : 'text-slate-100'}`} />
        <span className="text-[9px] font-mono-tech font-bold text-slate-200 leading-none mt-0.5 tabular-nums">
          {reloading ? 'RLD' : weaponAmmo.clip}
        </span>
      </button>

      {/* Custom-Positioned ADS / SCOPE Button */}
      <button
        onClick={onToggleAds}
        disabled={!me.alive}
        style={posStyle('ads')}
        aria-label="Toggle Scope ADS"
        className={`fixed z-20 pointer-events-auto w-[58px] h-[58px] rounded-full font-display font-bold text-[10px] tracking-wider border-2 flex flex-col items-center justify-center active:scale-90 transition-all ${
          isAds
            ? 'bg-cyan-400 text-slate-950 border-white shadow-[0_0_20px_rgba(34,211,238,0.75)]'
            : 'bg-slate-950/85 border-cyan-500/50 text-cyan-200'
        }`}
      >
        <Crosshair className="w-5 h-5" />
        <span className="leading-none mt-0.5">{activeWeapon === 'rail_sniper' ? 'SCOPE' : 'ADS'}</span>
      </button>

      {/* Custom-Positioned DASH Button */}
      <button
        onClick={onDash}
        disabled={dashCooldownFrac > 0 || !me.alive}
        style={posStyle('dash')}
        aria-label="Tactical Dash"
        className="fixed z-20 pointer-events-auto w-[50px] h-[50px] rounded-full bg-slate-950/84 border-2 border-cyan-500/55 text-cyan-200 text-[8.5px] font-display font-bold flex flex-col items-center justify-center active:scale-90 transition-transform disabled:opacity-45"
      >
        <Wind className="w-4 h-4" />
        <span className="leading-none mt-0.5">DASH</span>
      </button>

      {/* Custom-Positioned EMP Button */}
      <button
        onClick={onEmpPulse}
        disabled={!empReady || !me.alive}
        style={posStyle('emp')}
        aria-label="EMP Shockwave"
        className={`fixed z-20 pointer-events-auto w-[50px] h-[50px] rounded-full text-[8.5px] font-display font-bold flex flex-col items-center justify-center border-2 active:scale-90 transition-transform ${
          empReady
            ? 'bg-cyan-400 text-slate-950 border-white shadow-[0_0_18px_rgba(34,211,238,0.7)]'
            : 'bg-slate-950/84 border-slate-700 text-slate-300'
        }`}
      >
        <Zap className="w-4 h-4" />
        <span className="leading-none mt-0.5 tabular-nums">{empReady ? 'EMP' : `${me.empCharge}%`}</span>
      </button>

      {/* Custom-Positioned FIRE Button (4 designs + aim-while-firing drag!) */}
      <div className="fixed z-20 pointer-events-auto flex flex-col items-center gap-1" style={posStyle('fire')}>
        <button
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            fireDragRef.current = { pointerId: e.pointerId, lastX: e.clientX, lastY: e.clientY };
            onFireStart();
          }}
          onPointerMove={(e) => {
            const fd = fireDragRef.current;
            if (!fd || fd.pointerId !== e.pointerId || !settings.fireDragAim) return;
            e.stopPropagation();
            const dx = e.clientX - fd.lastX;
            const dy = e.clientY - fd.lastY;
            fd.lastX = e.clientX;
            fd.lastY = e.clientY;
            onFireAimDrag(dx, dy);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            fireDragRef.current = null;
            onFireEnd();
          }}
          onPointerCancel={() => {
            fireDragRef.current = null;
            onFireEnd();
          }}
          disabled={!me.alive}
          aria-label="Fire Weapon"
          className="active:scale-92 transition-transform select-none touch-none disabled:opacity-40"
        >
          <FireButtonVisual
            style={settings.fireButtonStyle}
            color={weaponDef.color}
            automatic={weaponDef.automatic}
          />
        </button>
      </div>

      {/* Bottom Dock: Collect prompt + HP/SHD + Bullet-Pip Strip + Weapon Switcher */}
      <div className="fixed bottom-0 left-0 right-0 pb-safe px-3 pt-1 flex flex-col gap-1.5 z-20 pointer-events-none">
        {canCollect && nearestLoot && nearestMeta && me.alive && (
          <button
            onClick={() => onCollectLoot(nearestLoot.node.id)}
            className="mx-auto min-h-[42px] px-4 rounded-xl font-display font-bold text-xs tracking-wider text-slate-950 flex items-center gap-2 pointer-events-auto active:scale-95 transition-transform"
            style={{
              backgroundColor: nearestMeta.color,
              boxShadow: `0 0 22px ${nearestMeta.color}99`,
            }}
          >
            <Package className="w-4 h-4" />
            COLLECT {nearestMeta.label.toUpperCase()} ({Math.round(nearestLoot.distance)}m)
          </button>
        )}

        {/* Compact Status & Bullet Strip Bar */}
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-950/84 border border-slate-800/90">
          <div className="flex-1 space-y-1 min-w-0 max-w-[210px]">
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] font-mono-tech font-bold text-sky-400 w-6">SHD</span>
              <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full bg-sky-400 transition-all duration-150" style={{ width: `${shieldPct}%` }} />
              </div>
              <span className="text-[9px] font-mono-tech font-bold text-sky-300 w-6 text-right tabular-nums">
                {Math.round(me.shield)}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] font-mono-tech font-bold w-6" style={{ color: hpBarColor }}>
                HP
              </span>
              <div className="flex-1 grid grid-cols-10 gap-0.5 h-2">
                {Array.from({ length: 10 }).map((_, i) => {
                  const filled = hpPct >= (i + 1) * 10 - 5;
                  return (
                    <div
                      key={i}
                      className="rounded-[2px] transition-colors duration-150"
                      style={{ backgroundColor: filled ? hpBarColor : 'rgba(30,41,59,0.8)' }}
                    />
                  );
                })}
              </div>
              <span className="text-[9px] font-mono-tech font-bold w-6 text-right tabular-nums" style={{ color: hpBarColor }}>
                {Math.round(me.hp)}
              </span>
            </div>
          </div>

          {/* Visual Bullet-Pip Magazine Strip + Count */}
          <div className="flex flex-col items-end gap-0.5 shrink-0">
            <div className="flex items-baseline gap-1 font-mono-tech tabular-nums leading-none">
              <span className="text-sm font-bold" style={{ color: lowAmmo ? '#fbbf24' : weaponDef.color }}>
                {weaponAmmo.clip}
              </span>
              <span className="text-[10px] text-slate-400">/ {weaponAmmo.reserve}</span>
            </div>
            {settings.showBulletStrip && (
              <div className="flex items-center gap-[2px]">
                {Array.from({ length: pipTotal }).map((_, i) => {
                  const activePip = i < pipFilled;
                  return (
                    <span
                      key={i}
                      className="w-[3.5px] h-[9px] rounded-t-full rounded-b-[1px] transition-colors"
                      style={{
                        backgroundColor: activePip ? (lowAmmo ? '#fbbf24' : weaponDef.color) : 'rgba(51,65,85,0.6)',
                      }}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Bottom 6-weapon switcher carousel */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pointer-events-auto pb-0.5">
          {WEAPON_ORDER.map((wid) => {
            const w = WEAPONS[wid];
            const owned = ownedWeapons.includes(wid) || settings.unlockAllPractice;
            const active = activeWeapon === wid;
            const a = ammo[wid];
            return (
              <button
                key={wid}
                onClick={() => owned && onSelectWeapon(wid)}
                disabled={!owned}
                className={`min-w-[72px] flex-1 min-h-[42px] px-2 py-1 rounded-xl border text-left transition-all active:scale-95 shrink-0 ${
                  active
                    ? 'bg-slate-900/95'
                    : owned
                      ? 'bg-slate-950/78 border-slate-700/80'
                      : 'bg-slate-950/55 border-slate-800/70 opacity-65'
                }`}
                style={active ? { borderColor: w.color, boxShadow: `0 0 14px ${w.color}44` } : undefined}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="font-display font-bold text-[10px] tracking-wider truncate"
                    style={{ color: owned ? w.color : '#64748b' }}
                  >
                    {w.shortName}
                  </span>
                  {!owned && <Lock className="w-3 h-3 text-slate-500 shrink-0" />}
                </div>
                <div className="text-[10px] font-mono-tech text-slate-300 tabular-nums mt-0.5 truncate">
                  {owned ? `${a.clip}/${a.reserve}` : 'Map Drop'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Eliminated / Respawn Overlay */}
      {!me.alive && (
        <div className="fixed inset-0 z-30 bg-rose-950/72 flex flex-col items-center justify-center p-6 text-center">
          <div className="font-display text-3xl font-bold tracking-widest text-rose-200">ELIMINATED</div>
          <div className="text-sm text-rose-100/90 mt-1.5">
            by <span className="font-bold text-white">{me.killedBy || 'Enemy'}</span>
          </div>
          <div className="mt-5 font-mono-tech text-4xl font-bold text-cyan-300 tabular-nums">
            {Math.max(1, Math.ceil(respawnLeftSec))}
          </div>
          <div className="text-xs font-mono-tech text-slate-300 tracking-wider mt-1">RESPAWNING...</div>
        </div>
      )}
    </div>
  );
}
