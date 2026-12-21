export type TeamId = 'red' | 'blue' | 'ffa';
export type GameMode = 'tdm' | 'ffa';
export type MatchPhase = 'lobby' | 'countdown' | 'playing' | 'ended';
export type WeaponId =
  | 'pulse_blaster'
  | 'burst_smg'
  | 'scatter_shotgun'
  | 'assault_rifle'
  | 'rail_sniper'
  | 'plasma_cannon';

export type LootType =
  | 'health'
  | 'shield'
  | 'ammo'
  | 'burst_smg'
  | 'scatter_shotgun'
  | 'assault_rifle'
  | 'rail_sniper'
  | 'plasma_cannon'
  | 'damage_boost'
  | 'speed_overdrive'
  | 'stealth_cloak'
  | 'airdrop';

export type CrosshairStyle = 'cross' | 'dot' | 'chevron' | 'circle';
export type ShakeLevel = 'off' | 'low' | 'full';
export type FireButtonStyle = 'bullet' | 'tactical' | 'trigger' | 'core';
export type HitSoundStyle = 'crisp' | 'arcade' | 'heavy';
export type HudControlId = 'fire' | 'ads' | 'reload' | 'dash' | 'emp' | 'joystick' | 'inspect' | 'radar';

export interface HudControlLayout {
  x: number; // viewport % (0-100)
  y: number; // viewport % (0-100)
  scale: number; // 0.65 - 1.5
  opacity: number; // 0.35 - 1.0
}

export type HudLayoutMap = Record<HudControlId, HudControlLayout>;

export const HUD_CONTROL_LABELS: Record<HudControlId, string> = {
  fire: 'FIRE',
  ads: 'SCOPE',
  reload: 'RELOAD',
  dash: 'DASH',
  emp: 'EMP',
  joystick: 'MOVE',
  inspect: 'INSPECT',
  radar: 'RADAR',
};

export const HUD_LAYOUT_PRESETS: Record<'classic' | 'claw' | 'lefty' | 'minimal', HudLayoutMap> = {
  classic: {
    fire: { x: 84, y: 74, scale: 1.0, opacity: 0.96 },
    ads: { x: 69, y: 79, scale: 0.95, opacity: 0.92 },
    reload: { x: 86, y: 58, scale: 0.96, opacity: 0.94 },
    dash: { x: 72, y: 63, scale: 0.88, opacity: 0.88 },
    emp: { x: 86, y: 46, scale: 0.88, opacity: 0.9 },
    joystick: { x: 18, y: 73, scale: 1.0, opacity: 0.84 },
    inspect: { x: 88, y: 18, scale: 0.82, opacity: 0.85 },
    radar: { x: 14, y: 14, scale: 0.92, opacity: 0.95 },
  },
  claw: {
    fire: { x: 16, y: 27, scale: 1.05, opacity: 0.95 },
    ads: { x: 84, y: 27, scale: 1.05, opacity: 0.95 },
    reload: { x: 85, y: 60, scale: 1.0, opacity: 0.95 },
    dash: { x: 82, y: 74, scale: 1.0, opacity: 0.92 },
    emp: { x: 68, y: 74, scale: 0.92, opacity: 0.9 },
    joystick: { x: 18, y: 74, scale: 1.05, opacity: 0.85 },
    inspect: { x: 88, y: 44, scale: 0.8, opacity: 0.82 },
    radar: { x: 50, y: 17, scale: 0.78, opacity: 0.92 },
  },
  lefty: {
    fire: { x: 16, y: 74, scale: 1.0, opacity: 0.96 },
    ads: { x: 31, y: 79, scale: 0.95, opacity: 0.92 },
    reload: { x: 14, y: 58, scale: 0.96, opacity: 0.94 },
    dash: { x: 28, y: 63, scale: 0.88, opacity: 0.88 },
    emp: { x: 14, y: 46, scale: 0.88, opacity: 0.9 },
    joystick: { x: 82, y: 73, scale: 1.0, opacity: 0.84 },
    inspect: { x: 12, y: 18, scale: 0.82, opacity: 0.85 },
    radar: { x: 86, y: 14, scale: 0.92, opacity: 0.95 },
  },
  minimal: {
    fire: { x: 85, y: 76, scale: 0.92, opacity: 0.72 },
    ads: { x: 71, y: 80, scale: 0.85, opacity: 0.68 },
    reload: { x: 87, y: 61, scale: 0.82, opacity: 0.7 },
    dash: { x: 73, y: 67, scale: 0.78, opacity: 0.65 },
    emp: { x: 88, y: 49, scale: 0.76, opacity: 0.68 },
    joystick: { x: 17, y: 75, scale: 0.88, opacity: 0.58 },
    inspect: { x: 89, y: 18, scale: 0.72, opacity: 0.62 },
    radar: { x: 13, y: 13, scale: 0.78, opacity: 0.78 },
  },
};

export interface GameSettings {
  touchSensitivity: number;
  gyroEnabled: boolean;
  gyroSensitivity: number;
  invertY: boolean;
  adsSensitivity: number;
  scopeSensitivity: number;
  aimAssist: boolean;
  leftHanded: boolean;
  autoReload: boolean;
  autoCollect: boolean;
  hapticsEnabled: boolean;
  masterVolume: number;
  crosshairStyle: CrosshairStyle;
  crosshairColor: string;
  fireButtonStyle: FireButtonStyle;
  fireDragAim: boolean;
  showMoveStick: boolean;
  bulletTracers: boolean;
  scopeOverlay: boolean;
  showBulletStrip: boolean;
  hitSoundStyle: HitSoundStyle;
  fov: number;
  shakeLevel: ShakeLevel;
  unlockAllPractice: boolean;
  hudLayout: HudLayoutMap;
}

export function cloneHudLayout(layout: HudLayoutMap): HudLayoutMap {
  return {
    fire: { ...layout.fire },
    ads: { ...layout.ads },
    reload: { ...layout.reload },
    dash: { ...layout.dash },
    emp: { ...layout.emp },
    joystick: { ...layout.joystick },
    inspect: { ...layout.inspect },
    radar: { ...layout.radar },
  };
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  touchSensitivity: 1.0,
  gyroEnabled: true,
  gyroSensitivity: 1.0,
  invertY: false,
  adsSensitivity: 0.65,
  scopeSensitivity: 0.45,
  aimAssist: true,
  leftHanded: false,
  autoReload: true,
  autoCollect: false,
  hapticsEnabled: true,
  masterVolume: 0.85,
  crosshairStyle: 'cross',
  crosshairColor: '#22d3ee',
  fireButtonStyle: 'bullet',
  fireDragAim: true,
  showMoveStick: false,
  bulletTracers: true,
  scopeOverlay: true,
  showBulletStrip: true,
  hitSoundStyle: 'crisp',
  fov: 58,
  shakeLevel: 'full',
  unlockAllPractice: false,
  hudLayout: cloneHudLayout(HUD_LAYOUT_PRESETS.classic),
};

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortName: string;
  code: string;
  color: string;
  colorHex: number;
  damage: number;
  pellets: number;
  clipSize: number;
  maxReserve: number;
  fireRateMs: number;
  reloadMs: number;
  automatic: boolean;
  recoil: number;
  shake: 'light' | 'heavy';
  beamWidth: number;
  critMultiplier: number;
  range: number;
  adsFovDelta: number;
  ejectsShell: boolean;
  shellColorHex: number;
  description: string;
  lootOnly: boolean;
  vibratePattern: number[];
}

export const WEAPON_ORDER: WeaponId[] = [
  'pulse_blaster',
  'burst_smg',
  'scatter_shotgun',
  'assault_rifle',
  'rail_sniper',
  'plasma_cannon',
];

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pulse_blaster: {
    id: 'pulse_blaster',
    name: 'MX-9 Tactical Pistol',
    shortName: 'MX-9',
    code: 'PISTOL',
    color: '#22d3ee',
    colorHex: 0x22d3ee,
    damage: 20,
    pellets: 1,
    clipSize: 12,
    maxReserve: 96,
    fireRateMs: 210,
    reloadMs: 1100,
    automatic: false,
    recoil: 0.14,
    shake: 'light',
    beamWidth: 0.024,
    critMultiplier: 1.5,
    range: 95,
    adsFovDelta: 10,
    ejectsShell: true,
    shellColorHex: 0xd9b355,
    description: 'Precision sidearm with reciprocating slide & cyan rail module.',
    lootOnly: false,
    vibratePattern: [22],
  },
  burst_smg: {
    id: 'burst_smg',
    name: 'Viper-45 Vector SMG',
    shortName: 'VIPER',
    code: 'SMG',
    color: '#facc15',
    colorHex: 0xfacc15,
    damage: 14,
    pellets: 1,
    clipSize: 28,
    maxReserve: 140,
    fireRateMs: 85,
    reloadMs: 1350,
    automatic: true,
    recoil: 0.095,
    shake: 'light',
    beamWidth: 0.022,
    critMultiplier: 1.5,
    range: 68,
    adsFovDelta: 11,
    ejectsShell: true,
    shellColorHex: 0xe6c365,
    description: 'High-RPM tactical SMG built for rapid close-quarters sweeps.',
    lootOnly: true,
    vibratePattern: [14],
  },
  scatter_shotgun: {
    id: 'scatter_shotgun',
    name: 'Breacher-12 Shotgun',
    shortName: 'M12',
    code: 'SHOTGUN',
    color: '#fb923c',
    colorHex: 0xfb923c,
    damage: 9,
    pellets: 5,
    clipSize: 6,
    maxReserve: 30,
    fireRateMs: 650,
    reloadMs: 1750,
    automatic: false,
    recoil: 0.36,
    shake: 'heavy',
    beamWidth: 0.032,
    critMultiplier: 1.5,
    range: 42,
    adsFovDelta: 8,
    ejectsShell: true,
    shellColorHex: 0xef4444,
    description: '5-pellet pump-action breacher with vented heat shield.',
    lootOnly: true,
    vibratePattern: [48, 22, 32],
  },
  assault_rifle: {
    id: 'assault_rifle',
    name: 'MK-18 Rail Carbine',
    shortName: 'MK-18',
    code: 'RIFLE',
    color: '#38bdf8',
    colorHex: 0x38bdf8,
    damage: 22,
    pellets: 1,
    clipSize: 30,
    maxReserve: 150,
    fireRateMs: 125,
    reloadMs: 1550,
    automatic: true,
    recoil: 0.145,
    shake: 'light',
    beamWidth: 0.026,
    critMultiplier: 1.6,
    range: 110,
    adsFovDelta: 15,
    ejectsShell: true,
    shellColorHex: 0xd4a947,
    description: 'Modular tactical carbine with red-dot optic & M-LOK rail.',
    lootOnly: true,
    vibratePattern: [20],
  },
  rail_sniper: {
    id: 'rail_sniper',
    name: 'Lancer-88 Rail Sniper',
    shortName: 'LANCER',
    code: 'SNIPER',
    color: '#c084fc',
    colorHex: 0xc084fc,
    damage: 78,
    pellets: 1,
    clipSize: 3,
    maxReserve: 15,
    fireRateMs: 1100,
    reloadMs: 2100,
    automatic: false,
    recoil: 0.44,
    shake: 'heavy',
    beamWidth: 0.06,
    critMultiplier: 1.6,
    range: 145,
    adsFovDelta: 26,
    ejectsShell: false,
    shellColorHex: 0xc084fc,
    description: 'Electromagnetic rail rifle with telescopic optic & piercing beam.',
    lootOnly: true,
    vibratePattern: [75, 25, 45],
  },
  plasma_cannon: {
    id: 'plasma_cannon',
    name: 'Hydra-6 Rotary Cannon',
    shortName: 'HYDRA',
    code: 'HEAVY',
    color: '#4ade80',
    colorHex: 0x4ade80,
    damage: 13,
    pellets: 1,
    clipSize: 45,
    maxReserve: 180,
    fireRateMs: 78,
    reloadMs: 2050,
    automatic: true,
    recoil: 0.095,
    shake: 'light',
    beamWidth: 0.03,
    critMultiplier: 1.5,
    range: 88,
    adsFovDelta: 9,
    ejectsShell: false,
    shellColorHex: 0x4ade80,
    description: 'Six-barrel rotary energy cannon with containment drum.',
    lootOnly: true,
    vibratePattern: [14],
  },
};

export interface LootMeta {
  type: LootType;
  label: string;
  shortLabel: string;
  color: string;
  category: 'restore' | 'weapon' | 'buff' | 'airdrop';
  effectText: string;
}

export const LOOT_META: Record<LootType, LootMeta> = {
  health: {
    type: 'health',
    label: 'Health Kit',
    shortLabel: 'HP',
    color: '#22c55e',
    category: 'restore',
    effectText: '+50 HP',
  },
  shield: {
    type: 'shield',
    label: 'Shield Battery',
    shortLabel: 'SHD',
    color: '#38bdf8',
    category: 'restore',
    effectText: '+50 Shield',
  },
  ammo: {
    type: 'ammo',
    label: 'Ammo Crate',
    shortLabel: 'AMMO',
    color: '#facc15',
    category: 'restore',
    effectText: 'Full Refill',
  },
  burst_smg: {
    type: 'burst_smg',
    label: 'Viper-45 SMG',
    shortLabel: 'VIPER',
    color: '#facc15',
    category: 'weapon',
    effectText: 'Weapon Unlocked',
  },
  scatter_shotgun: {
    type: 'scatter_shotgun',
    label: 'Breacher-12',
    shortLabel: 'M12',
    color: '#fb923c',
    category: 'weapon',
    effectText: 'Weapon Unlocked',
  },
  assault_rifle: {
    type: 'assault_rifle',
    label: 'MK-18 Carbine',
    shortLabel: 'MK18',
    color: '#38bdf8',
    category: 'weapon',
    effectText: 'Weapon Unlocked',
  },
  rail_sniper: {
    type: 'rail_sniper',
    label: 'Lancer-88 Rail',
    shortLabel: 'RAIL',
    color: '#c084fc',
    category: 'weapon',
    effectText: 'Weapon Unlocked',
  },
  plasma_cannon: {
    type: 'plasma_cannon',
    label: 'Hydra-6 Cannon',
    shortLabel: 'HYDRA',
    color: '#4ade80',
    category: 'weapon',
    effectText: 'Weapon Unlocked',
  },
  damage_boost: {
    type: 'damage_boost',
    label: 'Damage Boost',
    shortLabel: 'DMG',
    color: '#f43f5e',
    category: 'buff',
    effectText: '1.5x DMG · 15s',
  },
  speed_overdrive: {
    type: 'speed_overdrive',
    label: 'Speed Overdrive',
    shortLabel: 'SPD',
    color: '#06b6d4',
    category: 'buff',
    effectText: '1.8x Speed · 15s',
  },
  stealth_cloak: {
    type: 'stealth_cloak',
    label: 'Stealth Cloak',
    shortLabel: 'CLK',
    color: '#a78bfa',
    category: 'buff',
    effectText: 'Off Radar · 10s',
  },
  airdrop: {
    type: 'airdrop',
    label: 'Golden Airdrop',
    shortLabel: 'DROP',
    color: '#fbbf24',
    category: 'airdrop',
    effectText: 'Rare Weapon + Overcharge',
  },
};

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface RoomSettings {
  mode: GameMode;
  durationSec: 180 | 300 | 600;
  respawnSec: 5 | 8 | 12;
  arenaRadius: 50 | 100 | 250;
}

export interface PlayerState {
  id: string;
  name: string;
  team: TeamId;
  isHost: boolean;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  alive: boolean;
  respawnAt: number | null;
  killedBy: string | null;
  lat: number;
  lng: number;
  heading: number;
  kills: number;
  deaths: number;
  damageDealt: number;
  lootCollected: number;
  streak: number;
  bestStreak: number;
  activeWeapon: WeaponId;
  damageBoostUntil: number;
  speedBoostUntil: number;
  stealthUntil: number;
  empCharge: number;
  connected: boolean;
}

export interface ArenaSector {
  id: string;
  name: string;
  shortName: string;
  color: string;
  lat: number;
  lng: number;
  radius: number;
}

export interface LootNode {
  id: string;
  type: LootType;
  lat: number;
  lng: number;
  sectorId?: string;
  sectorName?: string;
  spawnedAt: number;
  expiresAt?: number;
  isDropped?: boolean;
  isAirdrop?: boolean;
}

export interface KillFeedItem {
  id: string;
  killerName: string;
  killerTeam: TeamId;
  victimName: string;
  victimTeam: TeamId;
  weapon: WeaponId | 'emp' | 'drone';
  isCrit: boolean;
  streak: number;
  ts: number;
}

export interface RoomSnapshot {
  code: string;
  phase: MatchPhase;
  settings: RoomSettings;
  center: GeoPoint;
  hostId: string;
  countdownEndsAt: number | null;
  matchEndsAt: number | null;
  nextAirdropAt: number | null;
  serverTime: number;
  scores: {
    red: number;
    blue: number;
  };
  sectors: ArenaSector[];
  players: PlayerState[];
  loot: LootNode[];
  killFeed: KillFeedItem[];
}

export interface FloatingDamage {
  id: number;
  amount: number;
  isCrit: boolean;
  xPercent: number;
  yPercent: number;
  label?: string;
  color?: string;
}

export interface WeaponAmmo {
  clip: number;
  reserve: number;
}

export type ServerMessage =
  | { type: 'room:state'; room: RoomSnapshot; youId?: string }
  | { type: 'room:error'; message: string }
  | { type: 'room:kicked'; message: string }
  | { type: 'match:countdown'; countdownEndsAt: number; serverTime: number }
  | { type: 'match:started'; matchEndsAt: number; serverTime: number }
  | { type: 'match:ended'; room: RoomSnapshot }
  | { type: 'loot:collected'; lootId: string; lootType: LootType; playerId: string; playerName: string; bonusWeapon?: WeaponId }
  | { type: 'loot:airdrop'; loot: LootNode }
  | { type: 'combat:hit'; targetId: string; attackerId: string; attackerName: string; damage: number; isCrit: boolean; shieldBroken: boolean; eliminated: boolean; weapon: WeaponId | 'emp'; headingFromVictim: number }
  | { type: 'combat:emp'; attackerId: string; attackerName: string; lat: number; lng: number; affectedIds: string[] }
  | { type: 'kill:feed'; item: KillFeedItem };

export type ClientMessage =
  | { type: 'room:create'; name: string; team: TeamId; settings: RoomSettings; center: GeoPoint }
  | { type: 'room:join'; code: string; name: string; team: TeamId; location?: GeoPoint }
  | { type: 'room:update_settings'; settings: Partial<RoomSettings> }
  | { type: 'room:switch_team'; team: TeamId }
  | { type: 'room:leave' }
  | { type: 'match:start' }
  | { type: 'match:rematch' }
  | { type: 'player:move'; lat: number; lng: number; heading: number; activeWeapon: WeaponId }
  | { type: 'loot:collect'; lootId: string }
  | { type: 'combat:shoot_player'; targetId: string; weapon: WeaponId; isCrit: boolean; distance: number }
  | { type: 'combat:emp_pulse'; lat: number; lng: number }
  | { type: 'combat:self_damage'; amount: number; source: string; weapon?: WeaponId }
  | { type: 'combat:add_stat'; kills?: number; damageDealt?: number; lootCollected?: number; streak?: number }
  | { type: 'ping'; ts: number };

const EARTH_RADIUS_M = 6371000;

export function haversineDistance(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function bearingDegrees(from: GeoPoint, to: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function offsetGeoPoint(origin: GeoPoint, eastMeters: number, northMeters: number): GeoPoint {
  const dLat = northMeters / EARTH_RADIUS_M;
  const dLng = eastMeters / (EARTH_RADIUS_M * Math.cos((origin.lat * Math.PI) / 180));
  return {
    lat: origin.lat + (dLat * 180) / Math.PI,
    lng: origin.lng + (dLng * 180) / Math.PI,
  };
}

export function metersBetween(origin: GeoPoint, target: GeoPoint): { east: number; north: number } {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const north = (toRad(target.lat - origin.lat)) * EARTH_RADIUS_M;
  const east = (toRad(target.lng - origin.lng)) * EARTH_RADIUS_M * Math.cos(toRad(origin.lat));
  return { east, north };
}

export function angleDiffDegrees(a: number, b: number): number {
  let d = (b - a + 540) % 360 - 180;
  if (d < -180) d += 360;
  return d;
}

export function formatTime(seconds: number): string {
  const clamped = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
