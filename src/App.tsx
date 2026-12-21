import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ARViewport, type ARViewportHandle } from './components/ARViewport';
import { CombatHUD } from './components/CombatHUD';
import { HudEditor } from './components/HudEditor';
import { LoadingScreen } from './components/LoadingScreen';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PostMatch } from './components/PostMatch';
import { SettingsDrawer } from './components/SettingsDrawer';
import { TacticalMap } from './components/TacticalMap';
import { TitleLobby, type CareerStats } from './components/TitleLobby';
import { audio } from './lib/audio';
import { LocalGameEngine } from './lib/localEngine';
import {
  angleDiffDegrees,
  bearingDegrees,
  cloneHudLayout,
  DEFAULT_GAME_SETTINGS,
  haversineDistance,
  HUD_LAYOUT_PRESETS,
  LOOT_META,
  offsetGeoPoint,
  WEAPON_ORDER,
  WEAPONS,
  type ArenaSector,
  type ClientMessage,
  type FloatingDamage,
  type GameSettings,
  type GeoPoint,
  type LootNode,
  type RoomSettings,
  type RoomSnapshot,
  type ServerMessage,
  type TeamId,
  type WeaponAmmo,
  type WeaponId,
} from './types/game';

const DEFAULT_GPS: GeoPoint = { lat: 37.7749, lng: -122.4194 };

function makeInitialAmmo(): Record<WeaponId, WeaponAmmo> {
  return {
    pulse_blaster: { clip: WEAPONS.pulse_blaster.clipSize, reserve: WEAPONS.pulse_blaster.maxReserve },
    burst_smg: { clip: WEAPONS.burst_smg.clipSize, reserve: WEAPONS.burst_smg.maxReserve },
    scatter_shotgun: { clip: WEAPONS.scatter_shotgun.clipSize, reserve: WEAPONS.scatter_shotgun.maxReserve },
    assault_rifle: { clip: WEAPONS.assault_rifle.clipSize, reserve: WEAPONS.assault_rifle.maxReserve },
    rail_sniper: { clip: WEAPONS.rail_sniper.clipSize, reserve: WEAPONS.rail_sniper.maxReserve },
    plasma_cannon: { clip: WEAPONS.plasma_cannon.clipSize, reserve: WEAPONS.plasma_cannon.maxReserve },
  };
}

function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem('nsg_settings_v2');
    if (!raw) return DEFAULT_GAME_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      ...DEFAULT_GAME_SETTINGS,
      ...parsed,
      hudLayout: {
        ...cloneHudLayout(HUD_LAYOUT_PRESETS.classic),
        ...(parsed.hudLayout ?? {}),
      },
    };
  } catch {
    return DEFAULT_GAME_SETTINGS;
  }
}

const DEFAULT_CAREER: CareerStats = { matches: 0, kills: 0, bestStreak: 0, loot: 0 };

function loadCareerStats(): CareerStats {
  try {
    const raw = localStorage.getItem('nsg_career_v1');
    if (!raw) return DEFAULT_CAREER;
    return { ...DEFAULT_CAREER, ...(JSON.parse(raw) as Partial<CareerStats>) };
  } catch {
    return DEFAULT_CAREER;
  }
}

export default function App() {
  const arRef = useRef<ARViewportHandle | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const localEngineRef = useRef<LocalGameEngine | null>(null);
  const quickSoloPendingRef = useRef(false);
  const lastMoveSentRef = useRef(0);
  const firingRef = useRef(false);
  const lastFireAtRef = useRef(0);
  const autoFireTimerRef = useRef<number | null>(null);
  const reloadTimerRef = useRef<number | null>(null);
  const reloadStartedAtRef = useRef(0);
  const reloadDurationRef = useRef(1100);
  const dashReadyAtRef = useRef(0);
  const invulnUntilRef = useRef(0);
  const serverOffsetRef = useRef(0);
  const damageSeqRef = useRef(1);
  const toastSeqRef = useRef(1);
  const lastCountdownNumRef = useRef<number | null>(null);
  const autoCollectIdRef = useRef<string | null>(null);
  const [showBootLoading, setShowBootLoading] = useState(true);
  const handleBootDone = useCallback(() => setShowBootLoading(false), []);

  // Saved operator preferences
  const [nickname, setNickname] = useState<string>(() => {
    try {
      return localStorage.getItem('nsg_name') || `Striker${Math.floor(10 + Math.random() * 89)}`;
    } catch {
      return 'Striker01';
    }
  });
  const [preferredTeam, setPreferredTeam] = useState<TeamId>(() => {
    try {
      const saved = localStorage.getItem('nsg_team');
      return saved === 'blue' || saved === 'ffa' ? saved : 'red';
    } catch {
      return 'red';
    }
  });
  const [settings, setSettings] = useState<GameSettings>(loadSettings);
  const [careerStats, setCareerStats] = useState<CareerStats>(loadCareerStats);
  const [showSettings, setShowSettings] = useState(false);
  const [showHudEditor, setShowHudEditor] = useState(false);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Network & room state
  const [connected, setConnected] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [youId, setYouId] = useState<string>('');
  const [clockTick, setClockTick] = useState(0);

  // View & device state
  const [showMap, setShowMap] = useState(false);
  const [pendingDeploy, setPendingDeploy] = useState(false);
  const [dropPin, setDropPin] = useState<GeoPoint | null>(null);
  const [gpsMode, setGpsMode] = useState<'gps' | 'joystick'>('gps');
  const [myLocation, setMyLocation] = useState<GeoPoint>(DEFAULT_GPS);
  const [myHeading, setMyHeading] = useState(0);
  const [isWalking, setIsWalking] = useState(false);
  const [isAds, setIsAds] = useState(false);
  const [simulatorMode, setSimulatorMode] = useState(true);
  const [muted, setMuted] = useState(false);
  const lastSectorIdRef = useRef<string | null>(null);
  const lastGpsLocRef = useRef<GeoPoint | null>(null);
  const autoDisabledSimRef = useRef(false);

  // Local combat state
  const [ownedWeapons, setOwnedWeapons] = useState<WeaponId[]>(['pulse_blaster']);
  const [activeWeapon, setActiveWeapon] = useState<WeaponId>('pulse_blaster');
  const [ammo, setAmmo] = useState<Record<WeaponId, WeaponAmmo>>(makeInitialAmmo);
  const [reloading, setReloading] = useState(false);
  const [floatingDamages, setFloatingDamages] = useState<FloatingDamage[]>([]);
  const [hitmarkerKey, setHitmarkerKey] = useState(0);
  const [hitmarkerCrit, setHitmarkerCrit] = useState(false);
  const [damageFlashKey, setDamageFlashKey] = useState(0);
  const [hitDirDeg, setHitDirDeg] = useState<number | null>(null);
  const [empWaveKey, setEmpWaveKey] = useState(0);
  const [dashWaveKey, setDashWaveKey] = useState(0);
  const [shakeClass, setShakeClass] = useState('');
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [colorLock, setColorLock] = useState<{ locked: boolean; isCrit: boolean; color: 'red' | 'blue' | null }>({
    locked: false,
    isCrit: false,
    color: null,
  });

  const me = useMemo(() => room?.players.find((p) => p.id === youId) ?? null, [room, youId]);

  const vibrate = useCallback((pattern: number | number[]) => {
    if (!settingsRef.current.hapticsEnabled) return;
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // ignore unsupported devices
    }
  }, []);

  // Persist preferences & sync volume
  useEffect(() => {
    try {
      localStorage.setItem('nsg_name', nickname);
    } catch {
      // ignore
    }
  }, [nickname]);

  useEffect(() => {
    try {
      localStorage.setItem('nsg_team', preferredTeam);
    } catch {
      // ignore
    }
  }, [preferredTeam]);

  useEffect(() => {
    try {
      localStorage.setItem('nsg_settings_v2', JSON.stringify(settings));
    } catch {
      // ignore
    }
    audio.setVolume(settings.masterVolume);
  }, [settings]);

  const showToast = useCallback((text: string, color = '#22d3ee') => {
    const id = toastSeqRef.current++;
    setToast({ id, text, color });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 1850);
  }, []);

  const pushFloatingDamage = useCallback((fd: Omit<FloatingDamage, 'id'>) => {
    const id = damageSeqRef.current++;
    setFloatingDamages((prev) => [...prev.slice(-6), { ...fd, id }]);
    window.setTimeout(() => {
      setFloatingDamages((prev) => prev.filter((item) => item.id !== id));
    }, 880);
  }, []);

  const triggerShake = useCallback((intensity: 'light' | 'heavy') => {
    const lvl = settingsRef.current.shakeLevel;
    if (lvl === 'off') return;
    const effective = lvl === 'low' ? 'light' : intensity;
    setShakeClass('');
    requestAnimationFrame(() => {
      setShakeClass(effective === 'heavy' ? 'anim-shake-heavy' : 'anim-shake-light');
    });
    window.setTimeout(() => setShakeClass(''), 320);
  }, []);

  const sendMsg = useCallback((msg: ClientMessage) => {
    if (localEngineRef.current?.isActive()) {
      localEngineRef.current.send(msg);
      return;
    }
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const resetLoadout = useCallback(() => {
    setOwnedWeapons(['pulse_blaster']);
    setActiveWeapon('pulse_blaster');
    setAmmo(makeInitialAmmo());
    setReloading(false);
    setIsAds(false);
    if (reloadTimerRef.current) {
      window.clearTimeout(reloadTimerRef.current);
      reloadTimerRef.current = null;
    }
  }, []);

  const youIdRef = useRef(youId);
  youIdRef.current = youId;

  const handleServerMessage = useCallback(
    (msg: ServerMessage) => {
      switch (msg.type) {
        case 'room:state':
          serverOffsetRef.current = msg.room.serverTime - Date.now();
          setRoom(msg.room);
          if (msg.youId) {
            setYouId(msg.youId);
            if (quickSoloPendingRef.current && !localEngineRef.current?.isActive()) {
              quickSoloPendingRef.current = false;
              const ws = wsRef.current;
              if (ws && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'match:start' }));
              }
            }
          }
          break;

        case 'room:error':
          setErrorMsg(msg.message);
          break;

        case 'match:countdown':
          serverOffsetRef.current = msg.serverTime - Date.now();
          resetLoadout();
          setShowMap(false);
          setPendingDeploy(false);
          setDropPin(null);
          lastSectorIdRef.current = null;
          lastCountdownNumRef.current = null;
          break;

        case 'match:started':
          serverOffsetRef.current = msg.serverTime - Date.now();
          resetLoadout();
          setPendingDeploy(true);
          setShowMap(true);
          audio.playCountdownBeep(true);
          vibrate([60, 40, 120]);
          showToast('CHOOSE DROP POINT!', '#22d3ee');
          break;

        case 'match:ended': {
          setRoom(msg.room);
          setShowMap(false);
          setPendingDeploy(false);
          setDropPin(null);
          setIsAds(false);
          audio.setLowHpHeartbeat(false);
          audio.playVictory();
          const myFinal = msg.room.players.find((p) => p.id === youIdRef.current);
          if (myFinal) {
            setCareerStats((prev) => {
              const next: CareerStats = {
                matches: prev.matches + 1,
                kills: prev.kills + myFinal.kills,
                bestStreak: Math.max(prev.bestStreak, myFinal.bestStreak),
                loot: prev.loot + myFinal.lootCollected,
              };
              try {
                localStorage.setItem('nsg_career_v1', JSON.stringify(next));
              } catch {
                // ignore
              }
              return next;
            });
          }
          break;
        }

        case 'loot:collected': {
          const meta = LOOT_META[msg.lootType];
          if (msg.playerId === youIdRef.current) {
            audio.playLootPickup(msg.lootType);
            vibrate([30, 20, 45]);
            if (
              msg.lootType === 'burst_smg' ||
              msg.lootType === 'scatter_shotgun' ||
              msg.lootType === 'assault_rifle' ||
              msg.lootType === 'rail_sniper' ||
              msg.lootType === 'plasma_cannon'
            ) {
              const wid = msg.lootType as WeaponId;
              setOwnedWeapons((prev) => (prev.includes(wid) ? prev : [...prev, wid]));
              setAmmo((prev) => ({
                ...prev,
                [wid]: { clip: WEAPONS[wid].clipSize, reserve: WEAPONS[wid].maxReserve },
              }));
              setActiveWeapon(wid);
              showToast(`${WEAPONS[wid].name.toUpperCase()} UNLOCKED!`, meta.color);
            } else if (msg.lootType === 'ammo') {
              setAmmo(makeInitialAmmo());
              showToast('ALL WEAPONS REFILLED!', meta.color);
            } else if (msg.lootType === 'airdrop' && msg.bonusWeapon) {
              const wid = msg.bonusWeapon;
              setOwnedWeapons((prev) => (prev.includes(wid) ? prev : [...prev, wid]));
              setAmmo((prev) => ({
                ...prev,
                [wid]: { clip: WEAPONS[wid].clipSize, reserve: WEAPONS[wid].maxReserve },
              }));
              setActiveWeapon(wid);
              showToast(`AIRDROP: ${WEAPONS[wid].name.toUpperCase()}!`, '#fbbf24');
            } else {
              showToast(`${meta.label.toUpperCase()} (${meta.effectText})`, meta.color);
            }
          } else if (msg.lootType === 'airdrop') {
            showToast(`${msg.playerName} claimed the Airdrop!`, '#fbbf24');
          }
          break;
        }

        case 'loot:airdrop':
          showToast('GOLDEN AIRDROP INCOMING!', '#fbbf24');
          audio.playLootPickup('airdrop');
          break;

        case 'combat:hit':
          if (msg.targetId === youIdRef.current) {
            if (Date.now() < invulnUntilRef.current) break;
            audio.playDamageTaken();
            if (msg.shieldBroken) audio.playShieldBreak();
            vibrate(msg.eliminated ? [160, 50, 220] : [60, 25, 45]);
            setDamageFlashKey((k) => k + 1);
            setHitDirDeg(msg.headingFromVictim);
            triggerShake(msg.damage >= 40 ? 'heavy' : 'light');
          } else if (msg.attackerId === youIdRef.current) {
            setHitmarkerCrit(msg.isCrit);
            setHitmarkerKey((k) => k + 1);
            audio.playHitmarker(msg.isCrit, settingsRef.current.hitSoundStyle);
            if (msg.eliminated) audio.playElimination(1);
            pushFloatingDamage({
              amount: msg.damage,
              isCrit: msg.isCrit,
              xPercent: 50 + (Math.random() - 0.5) * 14,
              yPercent: 44 + (Math.random() - 0.5) * 8,
            });
          }
          break;

        case 'combat:emp':
          if (msg.attackerId !== youIdRef.current) {
            showToast(`${msg.attackerName} triggered EMP!`, '#38bdf8');
          }
          setEmpWaveKey((k) => k + 1);
          audio.playEmpPulse();
          break;
      }
    },
    [pushFloatingDamage, resetLoadout, showToast, triggerShake, vibrate]
  );

  // Initialize standalone offline engine
  useEffect(() => {
    localEngineRef.current = new LocalGameEngine(handleServerMessage);
    return () => {
      localEngineRef.current?.stop();
      localEngineRef.current = null;
    };
  }, [handleServerMessage]);

  // WebSocket connection lifecycle (gracefully falls back to offline engine when no server is running)
  useEffect(() => {
    let closedByUs = false;
    let reconnectTimer: number | null = null;
    let attempts = 0;

    const connect = () => {
      if (!window.location.host || window.location.protocol === 'file:') {
        setConnected(false);
        return;
      }
      let ws: WebSocket;
      try {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const url = `${protocol}//${window.location.host}/ws`;
        ws = new WebSocket(url);
      } catch {
        setConnected(false);
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        attempts = 0;
        setConnected(true);
        setErrorMsg(null);
      };

      ws.onmessage = (evt) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(evt.data)) as ServerMessage;
        } catch {
          return;
        }
        handleServerMessage(msg);
      };

      ws.onclose = () => {
        setConnected(false);
        if (!closedByUs) {
          attempts += 1;
          const delay = Math.min(12000, 1500 * Math.min(attempts, 6));
          reconnectTimer = window.setTimeout(connect, delay);
        }
      };

      ws.onerror = () => {
        // Silent fallback: offline solo engine remains playable without a server
      };
    };

    connect();

    return () => {
      closedByUs = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [handleServerMessage]);

  // GPS tracking (real phone walking updates location, heading, and weapon bob!)
  useEffect(() => {
    if (!navigator.geolocation) {
      setGpsMode('joystick');
      return;
    }
    if (gpsMode !== 'gps') return;
    let walkResetTimer: number | null = null;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const next: GeoPoint = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (lastGpsLocRef.current) {
          const moved = haversineDistance(lastGpsLocRef.current, next);
          if (moved >= 0.6) {
            setIsWalking(true);
            if (walkResetTimer) window.clearTimeout(walkResetTimer);
            walkResetTimer = window.setTimeout(() => setIsWalking(false), 1200);
          }
        }
        lastGpsLocRef.current = next;
        setMyLocation(next);
        if (typeof pos.coords.heading === 'number' && !Number.isNaN(pos.coords.heading) && (pos.coords.speed ?? 0) > 0.8) {
          setMyHeading(pos.coords.heading);
        }
      },
      () => {
        setGpsMode('joystick');
      },
      { enableHighAccuracy: true, maximumAge: 600, timeout: 8000 }
    );
    return () => {
      navigator.geolocation.clearWatch(watchId);
      if (walkResetTimer) window.clearTimeout(walkResetTimer);
    };
  }, [gpsMode]);

  // Automatically turn off simulator drones when real multiplayer opponents join
  useEffect(() => {
    if (!room || autoDisabledSimRef.current) return;
    if (room.players.length > 1) {
      autoDisabledSimRef.current = true;
      setSimulatorMode(false);
    }
  }, [room]);

  // Sync player GPS to server smoothly (~5Hz)
  useEffect(() => {
    if (!room || room.phase === 'ended') return;
    const now = Date.now();
    if (now - lastMoveSentRef.current < 200) return;
    lastMoveSentRef.current = now;
    sendMsg({
      type: 'player:move',
      lat: myLocation.lat,
      lng: myLocation.lng,
      heading: myHeading,
      activeWeapon,
    });
  }, [activeWeapon, myHeading, myLocation.lat, myLocation.lng, room, sendMsg]);

  // UI clock tick
  useEffect(() => {
    const id = window.setInterval(() => {
      setClockTick((t) => t + 1);
      if (arRef.current) {
        const lock = arRef.current.getColorLock();
        setColorLock({ locked: lock.locked, isCrit: lock.isCrit, color: lock.color });
      }
    }, 140);
    return () => window.clearInterval(id);
  }, []);

  const nowServer = Date.now() + serverOffsetRef.current;
  const countdownLeftSec =
    room?.phase === 'countdown' && room.countdownEndsAt
      ? Math.max(0, (room.countdownEndsAt - nowServer) / 1000)
      : 0;

  useEffect(() => {
    if (room?.phase !== 'countdown') return;
    const num = Math.ceil(countdownLeftSec);
    if (num >= 1 && num <= 3 && lastCountdownNumRef.current !== num) {
      lastCountdownNumRef.current = num;
      audio.playCountdownBeep(false);
      vibrate(30);
    }
  }, [countdownLeftSec, room?.phase, vibrate]);

  useEffect(() => {
    const shouldPulse = Boolean(room?.phase === 'playing' && me?.alive && me.hp <= 30 && !muted);
    audio.setLowHpHeartbeat(shouldPulse);
    return () => audio.setLowHpHeartbeat(false);
  }, [me?.alive, me?.hp, muted, room?.phase]);

  const nearestLoot = useMemo<{ node: LootNode; distance: number } | null>(() => {
    if (!room || room.loot.length === 0) return null;
    let best: { node: LootNode; distance: number } | null = null;
    for (const node of room.loot) {
      const dist = haversineDistance(myLocation, node);
      if (!best || dist < best.distance) {
        best = { node, distance: dist };
      }
    }
    return best;
  }, [myLocation, room]);

  const currentSector = useMemo<ArenaSector | null>(() => {
    if (!room || !room.sectors || room.sectors.length === 0) return null;
    let best: ArenaSector = room.sectors[0];
    let bestD = Infinity;
    for (const sec of room.sectors) {
      const d = haversineDistance(sec, myLocation);
      if (d < bestD) {
        bestD = d;
        best = sec;
      }
    }
    return best;
  }, [myLocation, room]);

  // Show a crisp toast when walking into a new named arena sector
  useEffect(() => {
    if (!room || room.phase !== 'playing' || pendingDeploy || !currentSector) return;
    if (lastSectorIdRef.current && lastSectorIdRef.current !== currentSector.id) {
      showToast(`SECTOR: ${currentSector.name.toUpperCase()}`, currentSector.color);
    }
    lastSectorIdRef.current = currentSector.id;
  }, [currentSector, pendingDeploy, room, showToast]);

  // Compute floating AR directional loot beacons (nearest Medkit, unowned Gun, Golden Airdrop)
  const arLootBeacons = useMemo(() => {
    if (!room || room.phase !== 'playing' || room.loot.length === 0) return [];
    const pickSide = (diff: number): 'left' | 'right' | 'center' =>
      diff < -18 ? 'left' : diff > 18 ? 'right' : 'center';

    const result: Array<{
      id: string;
      label: string;
      color: string;
      distance: number;
      side: 'left' | 'right' | 'center';
      kind: 'health' | 'weapon' | 'airdrop';
    }> = [];

    // 1. Active Golden Airdrop
    const airdrop = room.loot
      .filter((l) => l.isAirdrop)
      .map((l) => ({ node: l, dist: haversineDistance(myLocation, l) }))
      .sort((a, b) => a.dist - b.dist)[0];
    if (airdrop) {
      const diff = angleDiffDegrees(myHeading, bearingDegrees(myLocation, airdrop.node));
      result.push({
        id: airdrop.node.id,
        label: 'DROP',
        color: '#fbbf24',
        distance: airdrop.dist,
        side: pickSide(diff),
        kind: 'airdrop',
      });
    }

    // 2. Nearest unowned weapon drop
    const nearestGun = room.loot
      .filter((l) => {
        const meta = LOOT_META[l.type];
        return meta.category === 'weapon' && !ownedWeapons.includes(l.type as WeaponId);
      })
      .map((l) => ({ node: l, dist: haversineDistance(myLocation, l) }))
      .sort((a, b) => a.dist - b.dist)[0];
    if (nearestGun) {
      const meta = LOOT_META[nearestGun.node.type];
      const diff = angleDiffDegrees(myHeading, bearingDegrees(myLocation, nearestGun.node));
      result.push({
        id: nearestGun.node.id,
        label: meta.shortLabel,
        color: meta.color,
        distance: nearestGun.dist,
        side: pickSide(diff),
        kind: 'weapon',
      });
    }

    // 3. Nearest Medkit
    const nearestHp = room.loot
      .filter((l) => l.type === 'health')
      .map((l) => ({ node: l, dist: haversineDistance(myLocation, l) }))
      .sort((a, b) => a.dist - b.dist)[0];
    if (nearestHp && (!me || me.hp < 85 || !nearestGun)) {
      const diff = angleDiffDegrees(myHeading, bearingDegrees(myLocation, nearestHp.node));
      result.push({
        id: nearestHp.node.id,
        label: 'HP',
        color: '#22c55e',
        distance: nearestHp.dist,
        side: pickSide(diff),
        kind: 'health',
      });
    }

    return result.slice(0, 3);
  }, [me, myHeading, myLocation, ownedWeapons, room]);

  // Live GPS-tracked AR markers for real multiplayer enemies and teammates
  const arPlayerMarkers = useMemo(() => {
    if (!room || !me || room.phase !== 'playing') return [];
    const now = Date.now();
    const w = WEAPONS[activeWeapon];
    const lockCone = isAds ? 16 : 24;
    const critCone = isAds ? 6 : 9;

    return room.players
      .filter((p) => p.id !== me.id && p.alive)
      .filter((p) => {
        const isEnemy = room.settings.mode === 'ffa' || p.team !== me.team;
        if (isEnemy && now < p.stealthUntil) return false;
        return true;
      })
      .map((p) => {
        const isEnemy = room.settings.mode === 'ffa' || p.team !== me.team;
        const distance = haversineDistance(myLocation, p);
        const diffDeg = angleDiffDegrees(myHeading, bearingDegrees(myLocation, p));
        const inRange = distance <= w.range + 12;
        const isLocked = isEnemy && inRange && Math.abs(diffDeg) <= lockCone;
        const isCrit = isLocked && (Math.abs(diffDeg) <= critCone || colorLock.locked);
        return {
          id: p.id,
          name: p.name,
          team: p.team,
          isEnemy,
          distance,
          diffDeg,
          hpPct: Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100)),
          isLocked,
          isCrit,
        };
      });
  }, [activeWeapon, colorLock.locked, isAds, me, myHeading, myLocation, room]);

  const lockedEnemy = useMemo(() => {
    const candidates = arPlayerMarkers.filter((m) => m.isLocked);
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => Math.abs(a.diffDeg) - Math.abs(b.diffDeg));
    return candidates[0];
  }, [arPlayerMarkers]);

  // Optional auto-collect nearby loot when toggled in Settings
  useEffect(() => {
    if (!settings.autoCollect || room?.phase !== 'playing' || !me?.alive) return;
    if (nearestLoot && nearestLoot.distance <= 15 && autoCollectIdRef.current !== nearestLoot.node.id) {
      autoCollectIdRef.current = nearestLoot.node.id;
      sendMsg({ type: 'loot:collect', lootId: nearestLoot.node.id });
    }
  }, [me?.alive, nearestLoot, room?.phase, sendMsg, settings.autoCollect]);

  const handleReload = useCallback(() => {
    if (reloading || !me?.alive) return;
    const w = WEAPONS[activeWeapon];
    const current = ammo[activeWeapon];
    if (current.clip >= w.clipSize || current.reserve <= 0) return;

    setReloading(true);
    setIsAds(false);
    reloadStartedAtRef.current = performance.now();
    reloadDurationRef.current = w.reloadMs;
    audio.playReload(activeWeapon);
    arRef.current?.triggerReload(w.reloadMs);
    vibrate([20, 40, 20]);

    reloadTimerRef.current = window.setTimeout(() => {
      setAmmo((prev) => {
        const cur = prev[activeWeapon];
        const needed = w.clipSize - cur.clip;
        const take = Math.min(needed, cur.reserve);
        return {
          ...prev,
          [activeWeapon]: { clip: cur.clip + take, reserve: cur.reserve - take },
        };
      });
      setReloading(false);
      reloadTimerRef.current = null;
    }, w.reloadMs);
  }, [activeWeapon, ammo, me?.alive, reloading, vibrate]);

  const fireOnce = useCallback(() => {
    if (!room || room.phase !== 'playing' || !me?.alive || reloading || showMap || showSettings || showHudEditor) return;
    const w = WEAPONS[activeWeapon];
    const now = performance.now();
    const speedMult = Date.now() < me.speedBoostUntil ? 0.72 : 1;
    if (now - lastFireAtRef.current < w.fireRateMs * speedMult) return;

    const currentAmmo = ammo[activeWeapon];
    if (currentAmmo.clip <= 0) {
      audio.playEmptyClick();
      if (currentAmmo.reserve > 0 && settingsRef.current.autoReload) handleReload();
      return;
    }

    lastFireAtRef.current = now;
    audio.playFire(activeWeapon);
    vibrate(w.vibratePattern);
    triggerShake(w.shake);

    setAmmo((prev) => ({
      ...prev,
      [activeWeapon]: { ...prev[activeWeapon], clip: Math.max(0, prev[activeWeapon].clip - 1) },
    }));

    const boostActive = Date.now() < me.damageBoostUntil;
    const result = arRef.current?.fire(activeWeapon, boostActive);

    // 1. Real multiplayer GPS-bearing PvP hit (works even if friend wears normal clothes!)
    if (lockedEnemy) {
      const isCrit = lockedEnemy.isCrit || Boolean(result?.isCrit);
      sendMsg({
        type: 'combat:shoot_player',
        targetId: lockedEnemy.id,
        weapon: activeWeapon,
        isCrit,
        distance: lockedEnemy.distance,
      });
    } else if (result && result.hitType === 'drone') {
      setHitmarkerCrit(result.isCrit);
      setHitmarkerKey((k) => k + 1);
      audio.playHitmarker(result.isCrit, settingsRef.current.hitSoundStyle);
      if (result.shieldBroken) audio.playShieldBreak();
      pushFloatingDamage({
        amount: result.damage,
        isCrit: result.isCrit,
        xPercent: result.screenX,
        yPercent: result.screenY,
      });

      if (result.eliminated) {
        audio.playElimination(me.streak + 1);
        vibrate([45, 25, 70]);
        sendMsg({ type: 'combat:add_stat', kills: 1, damageDealt: result.damage });
        const nextStreak = me.streak + 1;
        if (nextStreak === 2) showToast('DOUBLE KILL!', '#fbbf24');
        else if (nextStreak === 3) showToast('TRIPLE KILL!', '#fb923c');
        else if (nextStreak >= 4) showToast('UNSTOPPABLE!', '#f43f5e');
      } else {
        sendMsg({ type: 'combat:add_stat', damageDealt: result.damage });
      }
    } else if (result && result.hitType === 'color_target') {
      const enemy = room.players.find(
        (p) =>
          p.id !== me.id &&
          p.alive &&
          (room.settings.mode === 'ffa' || p.team !== me.team) &&
          haversineDistance(myLocation, p) <= w.range + 12
      );
      if (enemy) {
        sendMsg({
          type: 'combat:shoot_player',
          targetId: enemy.id,
          weapon: activeWeapon,
          isCrit: result.isCrit,
          distance: haversineDistance(myLocation, enemy),
        });
      } else {
        setHitmarkerCrit(result.isCrit);
        setHitmarkerKey((k) => k + 1);
        audio.playHitmarker(result.isCrit, settingsRef.current.hitSoundStyle);
        pushFloatingDamage({
          amount: result.damage,
          isCrit: result.isCrit,
          xPercent: 50,
          yPercent: 45,
        });
        sendMsg({ type: 'combat:add_stat', damageDealt: result.damage });
      }
    }

    if (currentAmmo.clip - 1 <= 0 && currentAmmo.reserve > 0 && settingsRef.current.autoReload) {
      window.setTimeout(() => handleReload(), 160);
    }
  }, [
    activeWeapon,
    ammo,
    handleReload,
    lockedEnemy,
    me,
    myLocation,
    pushFloatingDamage,
    reloading,
    room,
    sendMsg,
    showHudEditor,
    showMap,
    showSettings,
    showToast,
    triggerShake,
    vibrate,
  ]);

  const handleFireStart = useCallback(() => {
    audio.unlock();
    firingRef.current = true;
    fireOnce();
    if (autoFireTimerRef.current) window.clearInterval(autoFireTimerRef.current);
    if (WEAPONS[activeWeapon].automatic) {
      autoFireTimerRef.current = window.setInterval(() => {
        if (firingRef.current) fireOnce();
      }, 55);
    }
  }, [activeWeapon, fireOnce]);

  const handleFireEnd = useCallback(() => {
    firingRef.current = false;
    if (autoFireTimerRef.current) {
      window.clearInterval(autoFireTimerRef.current);
      autoFireTimerRef.current = null;
    }
  }, []);

  const handleEmpPulse = useCallback(() => {
    if (!me?.alive || me.empCharge < 100) return;
    audio.playEmpPulse();
    vibrate([100, 40, 140]);
    setEmpWaveKey((k) => k + 1);
    triggerShake('heavy');
    const dronesHit = arRef.current?.triggerEmpVisual() ?? 0;
    if (dronesHit > 0) {
      sendMsg({ type: 'combat:add_stat', damageDealt: dronesHit * 35 });
    }
    sendMsg({ type: 'combat:emp_pulse', lat: myLocation.lat, lng: myLocation.lng });
    showToast(`EMP SHOCKWAVE${dronesHit > 0 ? ` · ${dronesHit} HIT` : ''}!`, '#38bdf8');
  }, [me?.alive, me?.empCharge, myLocation.lat, myLocation.lng, sendMsg, showToast, triggerShake, vibrate]);

  const handleDash = useCallback(() => {
    if (!me?.alive || Date.now() < dashReadyAtRef.current) return;
    dashReadyAtRef.current = Date.now() + 3400;
    invulnUntilRef.current = Date.now() + 550;
    audio.playDash();
    vibrate([25, 15, 25]);
    setDashWaveKey((k) => k + 1);
    const rad = (myHeading * Math.PI) / 180;
    setMyLocation((prev) => offsetGeoPoint(prev, Math.sin(rad) * 5.5, Math.cos(rad) * 5.5));
  }, [me?.alive, myHeading, vibrate]);

  const handleJoystickMove = useCallback((eastDelta: number, northDelta: number) => {
    setMyLocation((prev) => offsetGeoPoint(prev, eastDelta, northDelta));
    setIsWalking(true);
    if (Math.hypot(eastDelta, northDelta) > 0.01) {
      const deg = (Math.atan2(eastDelta, northDelta) * 180) / Math.PI;
      setMyHeading((deg + 360) % 360);
    }
  }, []);

  const handleDroneAttack = useCallback(
    (damage: number, sourceName: string) => {
      if (!room || room.phase !== 'playing' || !me?.alive) return;
      if (Date.now() < invulnUntilRef.current) return;
      sendMsg({ type: 'combat:self_damage', amount: damage, source: sourceName, weapon: 'pulse_blaster' });
    },
    [me?.alive, room, sendMsg]
  );

  // Desktop keyboard controls
  useEffect(() => {
    if (room?.phase !== 'playing' || showSettings || showHudEditor) return;
    const held = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (held.has(k)) return;
      held.add(k);
      if (k === ' ') {
        e.preventDefault();
        handleFireStart();
      } else if (k === 'r') handleReload();
      else if (k === 'm') setShowMap((s) => !s);
      else if (k === 'e') handleEmpPulse();
      else if (k === 'q') setIsAds((a) => !a);
      else if (k === 'f') arRef.current?.triggerInspect();
      else if (k === 'shift') handleDash();
      else if (['1', '2', '3', '4', '5', '6'].includes(k)) {
        const w = WEAPON_ORDER[Number(k) - 1];
        if (w && (ownedWeapons.includes(w) || settingsRef.current.unlockAllPractice)) setActiveWeapon(w);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      held.delete(k);
      if (k === ' ') handleFireEnd();
    };
    const onBlur = () => {
      held.clear();
      handleFireEnd();
      setIsWalking(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    const walkTimer = window.setInterval(() => {
      let east = 0;
      let north = 0;
      if (held.has('w') || held.has('arrowup')) north += 1;
      if (held.has('s') || held.has('arrowdown')) north -= 1;
      if (held.has('d') || held.has('arrowright')) east += 1;
      if (held.has('a') || held.has('arrowleft')) east -= 1;
      if (east !== 0 || north !== 0) {
        const len = Math.hypot(east, north);
        handleJoystickMove((east / len) * 0.45, (north / len) * 0.45);
      } else {
        setIsWalking(false);
      }
    }, 45);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.clearInterval(walkTimer);
    };
  }, [
    handleDash,
    handleEmpPulse,
    handleFireEnd,
    handleFireStart,
    handleJoystickMove,
    handleReload,
    ownedWeapons,
    room?.phase,
    showHudEditor,
    showSettings,
  ]);

  const timeLeftSec =
    room?.phase === 'playing' && room.matchEndsAt
      ? Math.max(0, (room.matchEndsAt - nowServer) / 1000)
      : room?.settings.durationSec ?? 180;

  const nextAirdropSec =
    room?.phase === 'playing' && room.nextAirdropAt
      ? Math.max(0, Math.ceil((room.nextAirdropAt - nowServer) / 1000))
      : null;

  const respawnLeftSec =
    me && !me.alive && me.respawnAt ? Math.max(0, (me.respawnAt - nowServer) / 1000) : 0;

  const dashCooldownFrac = Math.max(0, (dashReadyAtRef.current - Date.now()) / 3400);
  const reloadProgress = reloading
    ? Math.max(0, Math.min(1, (performance.now() - reloadStartedAtRef.current) / Math.max(1, reloadDurationRef.current)))
    : 0;
  void clockTick;

  const isShowcase = !room || room.phase === 'lobby';
  const isPlaying = room?.phase === 'playing' && !pendingDeploy;

  const handleCreateRoom = (roomSettings: RoomSettings) => {
    audio.unlock();
    const wsOpen = wsRef.current?.readyState === WebSocket.OPEN;
    if (wsOpen) {
      localEngineRef.current?.stop();
      sendMsg({
        type: 'room:create',
        name: nickname,
        team: preferredTeam,
        settings: roomSettings,
        center: myLocation,
      });
    } else {
      setSimulatorMode(true);
      localEngineRef.current?.send(
        {
          type: 'room:create',
          name: nickname,
          team: preferredTeam,
          settings: roomSettings,
          center: myLocation,
        },
        false
      );
    }
  };

  const handleJoinRoom = (code: string) => {
    audio.unlock();
    localEngineRef.current?.stop();
    sendMsg({
      type: 'room:join',
      code,
      name: nickname,
      team: preferredTeam,
      location: myLocation,
    });
  };

  const handleQuickSolo = () => {
    audio.unlock();
    setSimulatorMode(true);
    const wsOpen = wsRef.current?.readyState === WebSocket.OPEN;
    if (wsOpen) {
      localEngineRef.current?.stop();
      quickSoloPendingRef.current = true;
      sendMsg({
        type: 'room:create',
        name: nickname,
        team: preferredTeam,
        settings: { mode: 'tdm', durationSec: 180, respawnSec: 5, arenaRadius: 100 },
        center: myLocation,
      });
    } else {
      quickSoloPendingRef.current = false;
      localEngineRef.current?.send(
        {
          type: 'room:create',
          name: nickname,
          team: preferredTeam,
          settings: { mode: 'tdm', durationSec: 180, respawnSec: 5, arenaRadius: 100 },
          center: myLocation,
        },
        true
      );
    }
  };

  const handleConfirmDeploy = () => {
    if (!room) return;
    const chosen = dropPin ?? room.center;
    setMyLocation(chosen);
    sendMsg({
      type: 'player:move',
      lat: chosen.lat,
      lng: chosen.lng,
      heading: myHeading,
      activeWeapon: 'pulse_blaster',
    });
    const sector = room.sectors?.reduce<ArenaSector | null>((best, sec) => {
      if (!best) return sec;
      return haversineDistance(sec, chosen) < haversineDistance(best, chosen) ? sec : best;
    }, null);
    lastSectorIdRef.current = sector?.id ?? null;
    setPendingDeploy(false);
    setShowMap(false);
    audio.playCountdownBeep(true);
    vibrate([40, 25, 80]);
    showToast(`DROPPED IN · ${(sector?.name ?? 'ARENA').toUpperCase()}`, sector?.color ?? '#4ade80');
  };

  const handleLeaveRoom = () => {
    if (localEngineRef.current?.isActive()) {
      localEngineRef.current.stop();
    } else {
      sendMsg({ type: 'room:leave' });
    }
    setRoom(null);
    setYouId('');
    setShowMap(false);
    setPendingDeploy(false);
    setDropPin(null);
    setIsAds(false);
    audio.setLowHpHeartbeat(false);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    audio.setMuted(next);
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#050814]">
      <ARViewport
        ref={arRef}
        activeWeapon={activeWeapon}
        myTeam={me?.team ?? preferredTeam}
        simulatorMode={simulatorMode}
        isPlaying={isPlaying}
        isShowcase={isShowcase}
        isWalking={isWalking}
        isAds={isAds}
        settings={settings}
        headingDeg={myHeading}
        onDroneAttack={handleDroneAttack}
        onHeadingDelta={(delta) => setMyHeading((h) => (h + delta + 360) % 360)}
        onAbsoluteHeading={(deg) => setMyHeading(deg)}
      />

      {(!room || room.phase === 'lobby') && (
        <TitleLobby
          screen={room ? 'lobby' : 'title'}
          room={room}
          youId={youId}
          nickname={nickname}
          preferredTeam={preferredTeam}
          activeWeapon={activeWeapon}
          careerStats={careerStats}
          errorMsg={errorMsg}
          connected={connected}
          onNicknameChange={setNickname}
          onPreferredTeamChange={setPreferredTeam}
          onSelectWeapon={setActiveWeapon}
          onOpenSettings={() => setShowSettings(true)}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onQuickSolo={handleQuickSolo}
          onUpdateSettings={(partial) => sendMsg({ type: 'room:update_settings', settings: partial })}
          onSwitchTeam={(team) => sendMsg({ type: 'room:switch_team', team })}
          onStartMatch={() => sendMsg({ type: 'match:start' })}
          onLeaveRoom={handleLeaveRoom}
          onClearError={() => setErrorMsg(null)}
        />
      )}

      {room?.phase === 'countdown' && (
        <div className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-[#040712]/72 pointer-events-none">
          <div className="text-xs font-mono-tech tracking-[0.35em] text-cyan-300 mb-3">DEPLOYING ARENA</div>
          <div
            key={Math.ceil(countdownLeftSec)}
            className="font-display text-8xl font-bold text-white anim-countdown drop-shadow-[0_0_32px_rgba(34,211,238,0.85)] tabular-nums"
          >
            {Math.max(1, Math.ceil(countdownLeftSec))}
          </div>
        </div>
      )}

      {room?.phase === 'playing' && me && !showMap && (
        <CombatHUD
          room={room}
          me={me}
          myLocation={myLocation}
          myHeading={myHeading}
          timeLeftSec={timeLeftSec}
          ownedWeapons={ownedWeapons}
          activeWeapon={activeWeapon}
          ammo={ammo}
          reloading={reloading}
          reloadProgress={reloadProgress}
          isAds={isAds}
          settings={settings}
          muted={muted}
          simulatorMode={simulatorMode}
          colorLock={colorLock}
          floatingDamages={floatingDamages}
          hitmarkerKey={hitmarkerKey}
          hitmarkerCrit={hitmarkerCrit}
          damageFlashKey={damageFlashKey}
          hitDirDeg={hitDirDeg}
          empWaveKey={empWaveKey}
          dashWaveKey={dashWaveKey}
          dashCooldownFrac={dashCooldownFrac}
          shakeClass={shakeClass}
          toast={toast}
          nearestLoot={nearestLoot}
          currentSectorName={currentSector?.name ?? null}
          nextAirdropSec={nextAirdropSec}
          arLootBeacons={arLootBeacons}
          arPlayerMarkers={arPlayerMarkers}
          lockedEnemy={lockedEnemy ? { name: lockedEnemy.name, distance: lockedEnemy.distance, isCrit: lockedEnemy.isCrit } : null}
          gpsMode={gpsMode}
          respawnLeftSec={respawnLeftSec}
          onSelectWeapon={(w) => {
            if ((ownedWeapons.includes(w) || settings.unlockAllPractice) && w !== activeWeapon) {
              vibrate(12);
              setActiveWeapon(w);
              setReloading(false);
              setIsAds(false);
              if (reloadTimerRef.current) {
                window.clearTimeout(reloadTimerRef.current);
                reloadTimerRef.current = null;
              }
            }
          }}
          onFireStart={handleFireStart}
          onFireEnd={handleFireEnd}
          onFireAimDrag={(dx, dy) => arRef.current?.nudgeAim(dx, dy)}
          onJoystickMove={handleJoystickMove}
          onToggleAds={() => setIsAds((a) => !a)}
          onInspect={() => arRef.current?.triggerInspect()}
          onReload={handleReload}
          onEmpPulse={handleEmpPulse}
          onDash={handleDash}
          onCollectLoot={(lootId) => sendMsg({ type: 'loot:collect', lootId })}
          onOpenMap={() => {
            setIsAds(false);
            setShowMap(true);
          }}
          onOpenSettings={() => setShowSettings(true)}
          onOpenHudEditor={() => {
            setIsAds(false);
            setShowHudEditor(true);
          }}
          onToggleSim={() => setSimulatorMode((s) => !s)}
          onToggleMute={handleToggleMute}
        />
      )}

      {room?.phase === 'playing' && me && (showMap || pendingDeploy) && (
        <TacticalMap
          center={room.center}
          arenaRadius={room.settings.arenaRadius}
          sectors={room.sectors ?? []}
          myLocation={myLocation}
          myHeading={myHeading}
          myTeam={me.team}
          myId={me.id}
          players={room.players}
          loot={room.loot}
          gpsMode={gpsMode}
          onToggleGpsMode={() => setGpsMode((m) => (m === 'gps' ? 'joystick' : 'gps'))}
          onJoystickMove={handleJoystickMove}
          onCollectLoot={(lootId) => sendMsg({ type: 'loot:collect', lootId })}
          onClose={() => {
            if (!pendingDeploy) setShowMap(false);
          }}
          nearestLoot={nearestLoot}
          speedBoostActive={Date.now() < me.speedBoostUntil}
          deployMode={pendingDeploy}
          dropPin={dropPin}
          onSelectDropPin={setDropPin}
          onConfirmDeploy={handleConfirmDeploy}
          nextAirdropSec={nextAirdropSec}
          currentSectorName={currentSector?.name ?? null}
        />
      )}

      {room?.phase === 'ended' && (
        <PostMatch
          room={room}
          youId={youId}
          onPlayAgain={() => sendMsg({ type: 'match:rematch' })}
          onLeave={handleLeaveRoom}
        />
      )}

      {showSettings && (
        <SettingsDrawer
          settings={settings}
          onChange={setSettings}
          onOpenHudEditor={() => setShowHudEditor(true)}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showHudEditor && (
        <HudEditor
          layout={settings.hudLayout}
          onSave={(layout) => {
            setSettings((prev) => ({ ...prev, hudLayout: layout }));
            setShowHudEditor(false);
            showToast('HUD LAYOUT SAVED', '#4ade80');
          }}
          onClose={() => setShowHudEditor(false)}
        />
      )}

      <OfflineIndicator />
      {showBootLoading && <LoadingScreen onDone={handleBootDone} />}
    </div>
  );
}
