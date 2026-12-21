import { useState } from 'react';
import { BookOpen, Check, Copy, LogOut, Play, Shield, Sliders, Trophy, Users, X, Zap } from 'lucide-react';
import type { RoomSettings, RoomSnapshot, TeamId, WeaponId } from '../types/game';
import { WEAPON_ORDER, WEAPONS } from '../types/game';
import { PWAInstallButton } from './PWAInstallButton';

export interface CareerStats {
  matches: number;
  kills: number;
  bestStreak: number;
  loot: number;
}

interface TitleLobbyProps {
  screen: 'title' | 'lobby';
  room: RoomSnapshot | null;
  youId: string;
  nickname: string;
  preferredTeam: TeamId;
  activeWeapon: WeaponId;
  careerStats: CareerStats;
  errorMsg: string | null;
  connected: boolean;
  onNicknameChange: (name: string) => void;
  onPreferredTeamChange: (team: TeamId) => void;
  onSelectWeapon: (w: WeaponId) => void;
  onOpenSettings: () => void;
  onCreateRoom: (settings: RoomSettings) => void;
  onJoinRoom: (code: string) => void;
  onQuickSolo: () => void;
  onUpdateSettings: (partial: Partial<RoomSettings>) => void;
  onSwitchTeam: (team: TeamId) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
  onClearError: () => void;
}

const DEFAULT_SETTINGS: RoomSettings = {
  mode: 'tdm',
  durationSec: 180,
  respawnSec: 5,
  arenaRadius: 100,
};

function BrandLockup() {
  return (
    <div className="flex flex-col items-center select-none pt-1">
      <div className="flex items-center gap-2.5">
        <span className="w-6 h-[2px] bg-gradient-to-r from-transparent to-cyan-400" />
        <span className="font-mono-tech text-[10px] font-bold tracking-[0.38em] text-cyan-300/90">
          AR TACTICAL
        </span>
        <span className="w-6 h-[2px] bg-gradient-to-l from-transparent to-rose-400" />
      </div>
      <h1 className="font-display font-bold text-[38px] sm:text-[44px] leading-none tracking-[0.14em] mt-1 bg-gradient-to-r from-cyan-300 via-white to-rose-400 bg-clip-text text-transparent drop-shadow-[0_0_24px_rgba(34,211,238,0.45)]">
        NEON STRIKE
      </h1>
      <div className="flex items-center gap-2 mt-1.5">
        <span className="w-10 h-[1px] bg-slate-700" />
        <span className="font-mono-tech font-bold text-[10px] tracking-[0.44em] text-slate-200">
          GO
        </span>
        <span className="w-10 h-[1px] bg-slate-700" />
      </div>
    </div>
  );
}

export function TitleLobby({
  screen,
  room,
  youId,
  nickname,
  preferredTeam,
  activeWeapon,
  careerStats,
  errorMsg,
  connected,
  onNicknameChange,
  onPreferredTeamChange,
  onSelectWeapon,
  onOpenSettings,
  onCreateRoom,
  onJoinRoom,
  onQuickSolo,
  onUpdateSettings,
  onSwitchTeam,
  onStartMatch,
  onLeaveRoom,
  onClearError,
}: TitleLobbyProps) {
  const [modalMode, setModalMode] = useState<'none' | 'create' | 'join' | 'guide'>('none');
  const [joinCode, setJoinCode] = useState('');
  const [settingsDraft, setSettingsDraft] = useState<RoomSettings>(DEFAULT_SETTINGS);
  const [copied, setCopied] = useState(false);

  const me = room?.players.find((p) => p.id === youId);
  const isHost = Boolean(me?.isHost);

  const handleCopyCode = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  if (screen === 'lobby' && room) {
    const redTeam = room.players.filter((p) => p.team === 'red');
    const blueTeam = room.players.filter((p) => p.team === 'blue');

    return (
      <div className="fixed inset-0 z-20 flex flex-col bg-[#050814]/92 overflow-y-auto pt-safe pb-safe px-4">
        <div className="max-w-md w-full mx-auto flex flex-col gap-4 py-3">
          {/* Room code header */}
          <div className="flex items-center justify-between gap-3">
            <button
              onClick={onLeaveRoom}
              className="min-h-[44px] px-3 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              Leave
            </button>

            <button
              onClick={handleCopyCode}
              className="min-h-[44px] px-4 rounded-xl bg-slate-900 border border-cyan-400/50 flex items-center gap-2.5 active:scale-95 transition-transform"
            >
              <span className="text-[11px] text-slate-400 font-mono-tech">ROOM</span>
              <span className="font-display text-2xl font-bold tracking-[0.2em] text-cyan-300 tabular-nums">
                {room.code}
              </span>
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-slate-400" />}
            </button>
          </div>

          {/* Team switcher (for TDM) */}
          {room.settings.mode === 'tdm' && (
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onSwitchTeam('red')}
                className={`min-h-[46px] rounded-xl font-display font-bold tracking-wider text-sm border transition-colors ${
                  me?.team === 'red'
                    ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                    : 'bg-slate-900/80 border-slate-800 text-slate-400'
                }`}
              >
                RED TEAM ({redTeam.length})
              </button>
              <button
                onClick={() => onSwitchTeam('blue')}
                className={`min-h-[46px] rounded-xl font-display font-bold tracking-wider text-sm border transition-colors ${
                  me?.team === 'blue'
                    ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                    : 'bg-slate-900/80 border-slate-800 text-slate-400'
                }`}
              >
                BLUE TEAM ({blueTeam.length})
              </button>
            </div>
          )}

          {/* Player roster */}
          <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-sm font-bold tracking-wider text-slate-200 flex items-center gap-2">
                <Users className="w-4 h-4 text-cyan-400" />
                Players ({room.players.length}/16)
              </h2>
              <span className="text-xs font-mono-tech text-slate-400">
                {room.settings.mode === 'tdm' ? 'Team Deathmatch' : 'Free-For-All'}
              </span>
            </div>
            <div className="space-y-2 max-h-[190px] overflow-y-auto no-scrollbar">
              {room.players.map((p) => {
                const badgeColor =
                  p.team === 'red'
                    ? 'text-rose-400'
                    : p.team === 'blue'
                      ? 'text-sky-400'
                      : 'text-amber-300';
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-slate-900/80 border border-slate-800/80"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{
                          backgroundColor:
                            p.team === 'red' ? '#f43f5e' : p.team === 'blue' ? '#38bdf8' : '#fbbf24',
                        }}
                      />
                      <span className="font-semibold text-sm text-slate-100 truncate">
                        {p.name}
                        {p.id === youId ? ' (You)' : ''}
                      </span>
                    </div>
                    <span className={`text-[11px] font-mono-tech font-bold uppercase shrink-0 ${badgeColor}`}>
                      {p.isHost ? 'Host' : p.team}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Match settings */}
          <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-4 space-y-3">
            <div className="font-display text-sm font-bold tracking-wider text-slate-200 flex items-center gap-2">
              <Shield className="w-4 h-4 text-cyan-400" />
              Match Settings
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] text-slate-400 font-mono-tech">Game Mode</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(['tdm', 'ffa'] as const).map((mode) => (
                  <button
                    key={mode}
                    disabled={!isHost}
                    onClick={() => onUpdateSettings({ mode })}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold border transition-colors ${
                      room.settings.mode === mode
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    } ${!isHost ? 'opacity-70' : ''}`}
                  >
                    {mode === 'tdm' ? 'Team Deathmatch' : 'Free-For-All'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <div className="text-[11px] text-slate-400 font-mono-tech mb-1">Duration</div>
                <div className="flex gap-1">
                  {([180, 300, 600] as const).map((dur) => (
                    <button
                      key={dur}
                      disabled={!isHost}
                      onClick={() => onUpdateSettings({ durationSec: dur })}
                      className={`flex-1 min-h-[38px] rounded-md text-[11px] font-mono-tech font-bold border ${
                        room.settings.durationSec === dur
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      {dur / 60}m
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-400 font-mono-tech mb-1">Respawn</div>
                <div className="flex gap-1">
                  {([5, 8, 12] as const).map((sec) => (
                    <button
                      key={sec}
                      disabled={!isHost}
                      onClick={() => onUpdateSettings({ respawnSec: sec })}
                      className={`flex-1 min-h-[38px] rounded-md text-[11px] font-mono-tech font-bold border ${
                        room.settings.respawnSec === sec
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-400 font-mono-tech mb-1">Radius</div>
                <div className="flex gap-1">
                  {([50, 100, 250] as const).map((rad) => (
                    <button
                      key={rad}
                      disabled={!isHost}
                      onClick={() => onUpdateSettings({ arenaRadius: rad })}
                      className={`flex-1 min-h-[38px] rounded-md text-[11px] font-mono-tech font-bold border ${
                        room.settings.arenaRadius === rad
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      {rad}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Start button */}
          <div className="mt-auto pt-2">
            {isHost ? (
              <button
                onClick={onStartMatch}
                className="w-full min-h-[54px] rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 font-display font-bold text-lg tracking-wider flex items-center justify-center gap-2 shadow-[0_0_24px_rgba(34,211,238,0.4)] active:scale-[0.98] transition-transform"
              >
                <Play className="w-5 h-5 fill-current" />
                START MATCH
              </button>
            ) : (
              <div className="w-full min-h-[54px] rounded-xl bg-slate-900 border border-slate-700 text-slate-300 font-display font-semibold text-sm tracking-wider flex items-center justify-center">
                Waiting for Host to start...
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Title Screen over live 3D rotating weapon showcase
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pt-safe pb-safe px-5 pointer-events-none">
      {/* Subtle tactical corner viewfinder brackets */}
      <div className="fixed inset-3 pointer-events-none opacity-45">
        <div className="absolute top-0 left-0 w-5 h-5 border-t-2 border-l-2 border-cyan-400/70" />
        <div className="absolute top-0 right-0 w-5 h-5 border-t-2 border-r-2 border-rose-400/70" />
        <div className="absolute bottom-0 left-0 w-5 h-5 border-b-2 border-l-2 border-cyan-400/50" />
        <div className="absolute bottom-0 right-0 w-5 h-5 border-b-2 border-r-2 border-rose-400/50" />
      </div>

      {/* Top title lockup + quick action buttons */}
      <div className="pt-3 sm:pt-7 flex flex-col items-center relative gap-2">
        <button
          onClick={() => setModalMode('guide')}
          aria-label="Field Guide"
          className="absolute left-0 top-3 min-h-[42px] min-w-[42px] rounded-xl bg-slate-950/80 border border-slate-700/80 text-slate-200 flex items-center justify-center pointer-events-auto active:scale-95 transition-transform"
        >
          <BookOpen className="w-4 h-4" />
        </button>
        <button
          onClick={onOpenSettings}
          aria-label="Open Settings"
          className="absolute right-0 top-3 min-h-[42px] min-w-[42px] rounded-xl bg-slate-950/80 border border-slate-700/80 text-cyan-300 flex items-center justify-center pointer-events-auto active:scale-95 transition-transform"
        >
          <Sliders className="w-5 h-5" />
        </button>
        <BrandLockup />
        <div className="flex items-center gap-2 pointer-events-auto">
          <PWAInstallButton compact />
          {careerStats.matches > 0 && (
            <div className="px-2.5 py-1 rounded-xl bg-slate-950/78 border border-slate-800/90 text-[10px] font-mono-tech text-slate-300 flex items-center gap-2">
              <Trophy className="w-3 h-3 text-amber-400" />
              <span>{careerStats.kills}K</span>
              <span className="text-slate-600">·</span>
              <span>{careerStats.bestStreak} STRK</span>
              <span className="text-slate-600">·</span>
              <span>{careerStats.matches} GP</span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom calm control sheet */}
      <div className="max-w-sm w-full mx-auto flex flex-col gap-2.5 pb-2 pointer-events-auto">
        {/* Interactive 3D Weapon Armory Preview Selector */}
        <div className="flex flex-col gap-1.5 pb-1">
          <div className="flex items-center justify-between text-[11px] font-mono-tech px-0.5">
            <span className="font-bold tracking-wider" style={{ color: WEAPONS[activeWeapon].color }}>
              {WEAPONS[activeWeapon].name}
            </span>
            <span className="text-slate-400">
              {WEAPONS[activeWeapon].damage * WEAPONS[activeWeapon].pellets} DMG · {WEAPONS[activeWeapon].clipSize} MAG
            </span>
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {WEAPON_ORDER.map((wid) => {
              const w = WEAPONS[wid];
              const active = activeWeapon === wid;
              return (
                <button
                  key={wid}
                  onClick={() => onSelectWeapon(wid)}
                  className={`px-2.5 min-h-[36px] rounded-lg text-[10px] font-display font-bold tracking-wider whitespace-nowrap shrink-0 border transition-colors ${
                    active ? 'bg-slate-900 text-white' : 'bg-slate-950/75 border-slate-800 text-slate-400'
                  }`}
                  style={active ? { borderColor: w.color, color: w.color } : undefined}
                >
                  {w.shortName}
                </button>
              );
            })}
          </div>
        </div>

        {errorMsg && (
          <div className="px-3.5 py-2.5 rounded-xl bg-rose-950/90 border border-rose-500/70 text-rose-200 text-xs flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button onClick={onClearError} className="font-bold text-rose-300">
              OK
            </button>
          </div>
        )}

        <button
          onClick={onQuickSolo}
          className="w-full min-h-[54px] rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 font-display font-bold text-lg tracking-wider flex items-center justify-center gap-2 shadow-[0_0_28px_rgba(34,211,238,0.42)] active:scale-[0.98] transition-transform"
        >
          <Zap className="w-5 h-5 fill-current" />
          {connected ? 'QUICK PLAY' : 'PLAY SOLO OFFLINE'}
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={() => setModalMode('create')}
            className="min-h-[48px] rounded-xl bg-slate-950/85 border border-cyan-400/50 text-cyan-200 font-display font-bold text-sm tracking-wider active:scale-[0.98] transition-transform"
          >
            {connected ? 'CREATE ROOM' : 'CUSTOM MATCH'}
          </button>
          <button
            onClick={() => setModalMode('join')}
            disabled={!connected}
            className="min-h-[48px] rounded-xl bg-slate-950/85 border border-slate-600/80 text-slate-100 font-display font-bold text-sm tracking-wider active:scale-[0.98] transition-transform disabled:opacity-45"
          >
            {connected ? 'JOIN CODE' : 'ONLINE ONLY'}
          </button>
        </div>

        <div className="text-center text-[11px] text-slate-400 font-mono-tech tracking-wide pt-0.5">
          6 Real 3D Guns · GPS Loot · Offline &amp; Multiplayer Ready
        </div>
      </div>

      {/* Field Guide Modal */}
      {modalMode === 'guide' && (
        <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4 pointer-events-auto">
          <div className="w-full max-w-sm max-h-[82vh] overflow-y-auto rounded-2xl bg-[#091022] border border-cyan-500/40 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold tracking-wider text-cyan-300">
                Quick Field Guide
              </h2>
              <button
                onClick={() => setModalMode('none')}
                className="w-8 h-8 rounded-lg bg-slate-900 text-slate-300 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs text-slate-300 leading-relaxed">
              <div>
                <div className="font-display font-bold text-white text-sm">1. Walk & Turn With Your Phone</div>
                <p>Live GPS tracks your real location and compass heading. Turn physically to aim at friends and loot drops.</p>
              </div>
              <div>
                <div className="font-display font-bold text-white text-sm">2. Pick Your Starting Sector</div>
                <p>Every match starts on the Tactical Map. Tap inside the circle to drop with your <strong>MX-9 Pistol</strong>.</p>
              </div>
              <div>
                <div className="font-display font-bold text-white text-sm">3. Loot 5 Arena Sectors</div>
                <p>
                  <span className="text-cyan-300">Core Hub</span> (MK-18), <span className="text-sky-300">North Plaza</span> (Lancer Sniper),{' '}
                  <span className="text-orange-300">East Overpass</span> (Breacher-12), <span className="text-emerald-300">South Dock</span> (Hydra-6),{' '}
                  <span className="text-violet-300">West Tower</span> (Viper-45).
                </p>
              </div>
              <div>
                <div className="font-display font-bold text-white text-sm">4. Customize Scopes & HUD</div>
                <p>Tap Settings to pick Fire button designs, scope sensitivity, hit sound style, or drag buttons in the HUD Editor.</p>
              </div>
            </div>
            <button
              onClick={() => setModalMode('none')}
              className="w-full min-h-[44px] rounded-xl bg-cyan-400 text-slate-950 font-display font-bold text-xs tracking-wider"
            >
              READY TO DROP
            </button>
          </div>
        </div>
      )}

      {/* Create / Join modal */}
      {(modalMode === 'create' || modalMode === 'join') && (
        <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4 pointer-events-auto">
          <div className="w-full max-w-sm rounded-2xl bg-[#091022] border border-cyan-500/40 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold tracking-wider text-cyan-300">
                {modalMode === 'create' ? 'Create Party Room' : 'Join Party Room'}
              </h2>
              <button
                onClick={() => setModalMode('none')}
                className="min-h-[36px] min-w-[36px] rounded-lg bg-slate-900 text-slate-400 hover:text-white text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-mono-tech text-slate-400 block">Your Nickname</label>
              <input
                type="text"
                maxLength={14}
                value={nickname}
                onChange={(e) => onNicknameChange(e.target.value)}
                placeholder="Enter callsign"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-sm font-semibold focus:outline-none focus:border-cyan-400"
              />
            </div>

            {modalMode === 'join' && (
              <div className="space-y-1.5">
                <label className="text-xs font-mono-tech text-slate-400 block">4-Letter Room Code</label>
                <input
                  type="text"
                  maxLength={4}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
                  placeholder="ABCD"
                  className="w-full min-h-[52px] px-4 rounded-xl bg-slate-950 border border-cyan-500/50 text-cyan-300 font-display text-2xl font-bold tracking-[0.35em] text-center uppercase focus:outline-none focus:border-cyan-300"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-mono-tech text-slate-400 block">Team</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['red', 'blue', 'ffa'] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => onPreferredTeamChange(t)}
                    className={`min-h-[42px] rounded-lg text-xs font-display font-bold uppercase border ${
                      preferredTeam === t
                        ? t === 'red'
                          ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                          : t === 'blue'
                            ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                            : 'bg-amber-500/25 border-amber-400 text-amber-200'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    {t === 'ffa' ? 'FFA' : t}
                  </button>
                ))}
              </div>
            </div>

            {modalMode === 'create' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-mono-tech text-slate-400 block mb-1">Mode</label>
                  <button
                    onClick={() =>
                      setSettingsDraft((s) => ({ ...s, mode: s.mode === 'tdm' ? 'ffa' : 'tdm' }))
                    }
                    className="w-full min-h-[40px] rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-cyan-200"
                  >
                    {settingsDraft.mode === 'tdm' ? 'Team DM' : 'Free-For-All'}
                  </button>
                </div>
                <div>
                  <label className="text-[11px] font-mono-tech text-slate-400 block mb-1">Duration</label>
                  <button
                    onClick={() =>
                      setSettingsDraft((s) => ({
                        ...s,
                        durationSec: s.durationSec === 180 ? 300 : s.durationSec === 300 ? 600 : 180,
                      }))
                    }
                    className="w-full min-h-[40px] rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono-tech font-bold text-slate-200"
                  >
                    {settingsDraft.durationSec / 60} mins
                  </button>
                </div>
              </div>
            )}

            <button
              onClick={() => {
                if (modalMode === 'create') {
                  onCreateRoom(settingsDraft);
                } else if (joinCode.length === 4) {
                  onJoinRoom(joinCode);
                }
                setModalMode('none');
              }}
              disabled={modalMode === 'join' && joinCode.length !== 4}
              className="w-full min-h-[50px] rounded-xl bg-cyan-400 text-slate-950 font-display font-bold text-base tracking-wider active:scale-[0.98] transition-transform disabled:opacity-40"
            >
              {modalMode === 'create' ? 'LAUNCH LOBBY' : 'JOIN ARENA'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
