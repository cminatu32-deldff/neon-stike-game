import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  ArenaSector,
  ClientMessage,
  GeoPoint,
  KillFeedItem,
  LootNode,
  LootType,
  MatchPhase,
  PlayerState,
  RoomSettings,
  RoomSnapshot,
  ServerMessage,
  TeamId,
  WeaponId,
} from './src/types/game.ts';
import { haversineDistance, offsetGeoPoint, WEAPONS, bearingDegrees } from './src/types/game.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DEFAULT_CENTER: GeoPoint = { lat: 37.7749, lng: -122.4194 };
const LOOT_COLLECT_RADIUS_M = 22;

const LOOT_POOL: LootType[] = [
  'health',
  'health',
  'shield',
  'shield',
  'ammo',
  'ammo',
  'burst_smg',
  'scatter_shotgun',
  'assault_rifle',
  'rail_sniper',
  'plasma_cannon',
  'damage_boost',
  'speed_overdrive',
  'stealth_cloak',
];

const RARE_WEAPONS: WeaponId[] = [
  'burst_smg',
  'scatter_shotgun',
  'assault_rifle',
  'rail_sniper',
  'plasma_cannon',
];

interface ServerRoom {
  code: string;
  phase: MatchPhase;
  settings: RoomSettings;
  center: GeoPoint;
  hostId: string;
  countdownEndsAt: number | null;
  matchEndsAt: number | null;
  nextAirdropAt: number | null;
  scores: { red: number; blue: number };
  sectors: ArenaSector[];
  players: Map<string, PlayerState>;
  sockets: Map<string, WebSocket>;
  loot: Map<string, LootNode>;
  pendingRespawns: Array<{ at: number; forcedType?: LootType }>;
  killFeed: KillFeedItem[];
  lastActivityAt: number;
  dirty: boolean;
}

const rooms = new Map<string, ServerRoom>();
const socketMeta = new Map<WebSocket, { roomCode: string; playerId: string }>();

function makeId(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
}

function generateRoomCode(): string {
  for (let i = 0; i < 100; i++) {
    let code = '';
    for (let j = 0; j < 4; j++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `NS${Math.floor(10 + Math.random() * 89)}`;
}

function randomGeoInRadius(center: GeoPoint, minM: number, maxM: number): GeoPoint {
  const angle = Math.random() * Math.PI * 2;
  const dist = minM + Math.sqrt(Math.random()) * Math.max(1, maxM - minM);
  return offsetGeoPoint(center, Math.cos(angle) * dist, Math.sin(angle) * dist);
}

function buildArenaSectors(center: GeoPoint, radius: number): ArenaSector[] {
  const offset = radius * 0.56;
  const zoneR = radius * 0.36;
  const definitions: Array<{ id: string; name: string; shortName: string; color: string; e: number; n: number; r: number }> = [
    { id: 'core', name: 'Core Hub', shortName: 'CORE', color: '#22d3ee', e: 0, n: 0, r: radius * 0.3 },
    { id: 'north', name: 'North Plaza', shortName: 'NORTH', color: '#38bdf8', e: 0, n: offset, r: zoneR },
    { id: 'east', name: 'East Overpass', shortName: 'EAST', color: '#fb923c', e: offset, n: 0, r: zoneR },
    { id: 'south', name: 'South Dock', shortName: 'SOUTH', color: '#4ade80', e: 0, n: -offset, r: zoneR },
    { id: 'west', name: 'West Tower', shortName: 'WEST', color: '#c084fc', e: -offset, n: 0, r: zoneR },
  ];
  return definitions.map((d) => {
    const pos = offsetGeoPoint(center, d.e, d.n);
    return { id: d.id, name: d.name, shortName: d.shortName, color: d.color, lat: pos.lat, lng: pos.lng, radius: d.r };
  });
}

function findNearestSector(sectors: ArenaSector[], point: GeoPoint): ArenaSector | undefined {
  let best: ArenaSector | undefined;
  let bestDist = Infinity;
  for (const s of sectors) {
    const d = haversineDistance(s, point);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

function sendJson(ws: WebSocket | undefined, msg: ServerMessage): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcast(room: ServerRoom, msg: ServerMessage): void {
  const payload = JSON.stringify(msg);
  for (const ws of room.sockets.values()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  }
}

function toSnapshot(room: ServerRoom): RoomSnapshot {
  return {
    code: room.code,
    phase: room.phase,
    settings: room.settings,
    center: room.center,
    hostId: room.hostId,
    countdownEndsAt: room.countdownEndsAt,
    matchEndsAt: room.matchEndsAt,
    nextAirdropAt: room.nextAirdropAt,
    serverTime: Date.now(),
    scores: { ...room.scores },
    sectors: room.sectors,
    players: Array.from(room.players.values()),
    loot: Array.from(room.loot.values()),
    killFeed: room.killFeed.slice(0, 12),
  };
}

function broadcastState(room: ServerRoom): void {
  room.dirty = false;
  broadcast(room, { type: 'room:state', room: toSnapshot(room) });
}

function pickSpacedPoint(room: ServerRoom, origin: GeoPoint, minM: number, maxM: number, minGapM = 11): GeoPoint {
  for (let attempt = 0; attempt < 18; attempt++) {
    const candidate = randomGeoInRadius(origin, minM, maxM);
    if (haversineDistance(room.center, candidate) > room.settings.arenaRadius * 0.94) continue;
    let tooClose = false;
    for (const existing of room.loot.values()) {
      if (haversineDistance(existing, candidate) < minGapM) {
        tooClose = true;
        break;
      }
    }
    if (!tooClose) return candidate;
  }
  return randomGeoInRadius(origin, minM, Math.max(minM + 2, maxM));
}

function spawnLootNode(
  room: ServerRoom,
  type?: LootType,
  minM = 8,
  maxM?: number,
  isAirdrop = false,
  isDropped = false,
  exactPos?: GeoPoint,
  targetSector?: ArenaSector
): LootNode {
  const radius = maxM ?? Math.max(22, room.settings.arenaRadius * 0.88);
  const chosenType: LootType = type ?? LOOT_POOL[Math.floor(Math.random() * LOOT_POOL.length)];
  const anchor = targetSector ?? room.center;
  const minGap = Math.max(9, Math.min(18, room.settings.arenaRadius * 0.14));
  const pos = exactPos ?? pickSpacedPoint(room, anchor, minM, targetSector ? targetSector.radius * 0.85 : radius, minGap);
  const sector = targetSector ?? findNearestSector(room.sectors, pos);

  const node: LootNode = {
    id: makeId('loot'),
    type: chosenType,
    lat: pos.lat,
    lng: pos.lng,
    sectorId: sector?.id,
    sectorName: sector?.name,
    spawnedAt: Date.now(),
    isAirdrop,
    isDropped,
  };
  room.loot.set(node.id, node);
  return node;
}

function populateInitialLoot(room: ServerRoom): void {
  room.sectors = buildArenaSectors(room.center, room.settings.arenaRadius);
  room.loot.clear();
  room.pendingRespawns = [];

  // Purposefully place distinct guns, medkits, shields, ammo, and buffs across all 5 arena sectors!
  const sectorLoadouts: Record<string, LootType[]> = {
    core: ['assault_rifle', 'shield', 'damage_boost'],
    north: ['rail_sniper', 'health', 'ammo'],
    east: ['scatter_shotgun', 'health', 'speed_overdrive'],
    south: ['plasma_cannon', 'shield', 'health'],
    west: ['burst_smg', 'stealth_cloak', 'ammo'],
  };

  for (const sector of room.sectors) {
    const items = sectorLoadouts[sector.id] ?? ['health', 'ammo'];
    items.forEach((itemType, idx) => {
      spawnLootNode(room, itemType, idx === 0 ? 3 : 6, sector.radius * 0.88, false, false, undefined, sector);
    });
  }

  // Extra scattered medkits, ammo & power-ups for larger radii
  const extraCount = room.settings.arenaRadius >= 250 ? 10 : room.settings.arenaRadius >= 100 ? 5 : 2;
  for (let i = 0; i < extraCount; i++) {
    const sec = room.sectors[i % room.sectors.length];
    const t: LootType = i % 3 === 0 ? 'health' : i % 3 === 1 ? 'shield' : 'ammo';
    spawnLootNode(room, t, 5, sec.radius * 0.9, false, false, undefined, sec);
  }
}

function resetPlayersForMatch(room: ServerRoom): void {
  room.scores = { red: 0, blue: 0 };
  room.killFeed = [];
  for (const player of room.players.values()) {
    player.hp = 100;
    player.maxHp = 100;
    player.shield = 50;
    player.maxShield = 75;
    player.alive = true;
    player.respawnAt = null;
    player.killedBy = null;
    player.kills = 0;
    player.deaths = 0;
    player.damageDealt = 0;
    player.lootCollected = 0;
    player.streak = 0;
    player.bestStreak = 0;
    player.activeWeapon = 'pulse_blaster';
    player.damageBoostUntil = 0;
    player.speedBoostUntil = 0;
    player.stealthUntil = 0;
    player.empCharge = 25;
  }
}

function sanitizeName(raw: string): string {
  const cleaned = String(raw || '').trim().replace(/[^\w\s-]/g, '').slice(0, 14);
  return cleaned || `Striker${Math.floor(10 + Math.random() * 89)}`;
}

function sanitizeSettings(input?: Partial<RoomSettings>, fallback?: RoomSettings): RoomSettings {
  const base: RoomSettings = fallback ?? {
    mode: 'tdm',
    durationSec: 180,
    respawnSec: 5,
    arenaRadius: 100,
  };
  const mode = input?.mode === 'ffa' ? 'ffa' : input?.mode === 'tdm' ? 'tdm' : base.mode;
  const durationSec = ([180, 300, 600] as const).includes(input?.durationSec as 180 | 300 | 600)
    ? (input!.durationSec as 180 | 300 | 600)
    : base.durationSec;
  const respawnSec = ([5, 8, 12] as const).includes(input?.respawnSec as 5 | 8 | 12)
    ? (input!.respawnSec as 5 | 8 | 12)
    : base.respawnSec;
  const arenaRadius = ([50, 100, 250] as const).includes(input?.arenaRadius as 50 | 100 | 250)
    ? (input!.arenaRadius as 50 | 100 | 250)
    : base.arenaRadius;
  return { mode, durationSec, respawnSec, arenaRadius };
}

function pushKillFeed(room: ServerRoom, item: KillFeedItem): void {
  room.killFeed.unshift(item);
  if (room.killFeed.length > 16) room.killFeed.length = 16;
  broadcast(room, { type: 'kill:feed', item });
}

function applyDamage(
  room: ServerRoom,
  victim: PlayerState,
  amount: number,
  attacker: PlayerState | null,
  weapon: WeaponId | 'emp' | 'drone',
  isCrit: boolean,
  sourceName: string
): { shieldBroken: boolean; eliminated: boolean; actualDamage: number } {
  if (!victim.alive || room.phase !== 'playing') {
    return { shieldBroken: false, eliminated: false, actualDamage: 0 };
  }

  let remaining = Math.max(1, Math.round(amount));
  const actualDamage = remaining;
  let shieldBroken = false;

  if (victim.shield > 0) {
    const absorbed = Math.min(victim.shield, remaining);
    victim.shield -= absorbed;
    remaining -= absorbed;
    if (victim.shield === 0 && absorbed > 0) shieldBroken = true;
  }

  if (remaining > 0) {
    victim.hp = Math.max(0, victim.hp - remaining);
  }

  if (attacker) {
    attacker.damageDealt += actualDamage;
    attacker.empCharge = Math.min(100, attacker.empCharge + Math.round(actualDamage * 0.45));
  }

  let eliminated = false;
  if (victim.hp <= 0) {
    eliminated = true;
    victim.alive = false;
    victim.deaths += 1;
    victim.streak = 0;
    victim.killedBy = attacker ? attacker.name : sourceName;
    victim.respawnAt = Date.now() + room.settings.respawnSec * 1000;

    if (attacker && attacker.id !== victim.id) {
      attacker.kills += 1;
      attacker.streak += 1;
      attacker.bestStreak = Math.max(attacker.bestStreak, attacker.streak);
      attacker.empCharge = Math.min(100, attacker.empCharge + 22);
      if (room.settings.mode === 'tdm') {
        if (attacker.team === 'red') room.scores.red += 1;
        if (attacker.team === 'blue') room.scores.blue += 1;
      }
    }

    // Drop loot at victim's GPS coordinates
    const dropType: LootType =
      victim.activeWeapon !== 'pulse_blaster' ? victim.activeWeapon : 'health';
    spawnLootNode(room, dropType, 0, 0, false, true, { lat: victim.lat, lng: victim.lng });

    pushKillFeed(room, {
      id: makeId('kf'),
      killerName: attacker ? attacker.name : sourceName,
      killerTeam: attacker ? attacker.team : victim.team === 'red' ? 'blue' : 'red',
      victimName: victim.name,
      victimTeam: victim.team,
      weapon,
      isCrit,
      streak: attacker ? attacker.streak : 0,
      ts: Date.now(),
    });
  }

  room.dirty = true;
  return { shieldBroken, eliminated, actualDamage };
}

function handleMessage(ws: WebSocket, raw: string): void {
  let msg: ClientMessage;
  try {
    msg = JSON.parse(raw) as ClientMessage;
  } catch {
    return;
  }

  if (msg.type === 'ping') {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'pong', ts: msg.ts, serverTime: Date.now() }));
    }
    return;
  }

  if (msg.type === 'room:create') {
    leaveCurrentRoom(ws);
    const code = generateRoomCode();
    const playerId = makeId('p');
    const settings = sanitizeSettings(msg.settings);
    const center: GeoPoint =
      msg.center && Number.isFinite(msg.center.lat) && Number.isFinite(msg.center.lng)
        ? msg.center
        : DEFAULT_CENTER;
    const team: TeamId = settings.mode === 'ffa' ? 'ffa' : msg.team === 'blue' ? 'blue' : 'red';

    const room: ServerRoom = {
      code,
      phase: 'lobby',
      settings,
      center,
      hostId: playerId,
      countdownEndsAt: null,
      matchEndsAt: null,
      nextAirdropAt: null,
      scores: { red: 0, blue: 0 },
      sectors: [],
      players: new Map(),
      sockets: new Map(),
      loot: new Map(),
      pendingRespawns: [],
      killFeed: [],
      lastActivityAt: Date.now(),
      dirty: false,
    };

    const player: PlayerState = {
      id: playerId,
      name: sanitizeName(msg.name),
      team,
      isHost: true,
      hp: 100,
      maxHp: 100,
      shield: 50,
      maxShield: 75,
      alive: true,
      respawnAt: null,
      killedBy: null,
      lat: center.lat,
      lng: center.lng,
      heading: 0,
      kills: 0,
      deaths: 0,
      damageDealt: 0,
      lootCollected: 0,
      streak: 0,
      bestStreak: 0,
      activeWeapon: 'pulse_blaster',
      damageBoostUntil: 0,
      speedBoostUntil: 0,
      stealthUntil: 0,
      empCharge: 25,
      connected: true,
    };

    room.players.set(playerId, player);
    room.sockets.set(playerId, ws);
    rooms.set(code, room);
    socketMeta.set(ws, { roomCode: code, playerId });
    populateInitialLoot(room);

    sendJson(ws, { type: 'room:state', room: toSnapshot(room), youId: playerId });
    return;
  }

  if (msg.type === 'room:join') {
    const code = String(msg.code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      sendJson(ws, { type: 'room:error', message: `Room "${code}" not found. Check the 4-letter code.` });
      return;
    }
    if (room.players.size >= 16) {
      sendJson(ws, { type: 'room:error', message: 'Room is full (max 16 players).' });
      return;
    }

    leaveCurrentRoom(ws);
    const playerId = makeId('p');
    const team: TeamId =
      room.settings.mode === 'ffa'
        ? 'ffa'
        : msg.team === 'blue' || msg.team === 'red'
          ? msg.team
          : Array.from(room.players.values()).filter((p) => p.team === 'red').length <=
              Array.from(room.players.values()).filter((p) => p.team === 'blue').length
            ? 'red'
            : 'blue';

    const startPos =
      msg.location && Number.isFinite(msg.location.lat) && haversineDistance(room.center, msg.location) <= room.settings.arenaRadius * 3
        ? msg.location
        : randomGeoInRadius(room.center, 4, 14);

    const player: PlayerState = {
      id: playerId,
      name: sanitizeName(msg.name),
      team,
      isHost: false,
      hp: 100,
      maxHp: 100,
      shield: 50,
      maxShield: 75,
      alive: true,
      respawnAt: null,
      killedBy: null,
      lat: startPos.lat,
      lng: startPos.lng,
      heading: 0,
      kills: 0,
      deaths: 0,
      damageDealt: 0,
      lootCollected: 0,
      streak: 0,
      bestStreak: 0,
      activeWeapon: 'pulse_blaster',
      damageBoostUntil: 0,
      speedBoostUntil: 0,
      stealthUntil: 0,
      empCharge: 25,
      connected: true,
    };

    room.players.set(playerId, player);
    room.sockets.set(playerId, ws);
    room.lastActivityAt = Date.now();
    socketMeta.set(ws, { roomCode: code, playerId });

    sendJson(ws, { type: 'room:state', room: toSnapshot(room), youId: playerId });
    broadcastState(room);
    return;
  }

  const meta = socketMeta.get(ws);
  if (!meta) return;
  const room = rooms.get(meta.roomCode);
  if (!room) return;
  const player = room.players.get(meta.playerId);
  if (!player) return;
  room.lastActivityAt = Date.now();

  switch (msg.type) {
    case 'room:leave':
      leaveCurrentRoom(ws);
      break;

    case 'room:update_settings':
      if (!player.isHost || room.phase !== 'lobby') return;
      room.settings = sanitizeSettings(msg.settings, room.settings);
      if (room.settings.mode === 'ffa') {
        for (const p of room.players.values()) p.team = 'ffa';
      } else {
        let redCount = 0;
        let blueCount = 0;
        for (const p of room.players.values()) {
          if (p.team === 'red') redCount++;
          else if (p.team === 'blue') blueCount++;
        }
        for (const p of room.players.values()) {
          if (p.team === 'ffa') {
            p.team = redCount <= blueCount ? 'red' : 'blue';
            if (p.team === 'red') redCount++;
            else blueCount++;
          }
        }
      }
      populateInitialLoot(room);
      broadcastState(room);
      break;

    case 'room:switch_team':
      if (room.settings.mode === 'ffa') return;
      player.team = msg.team === 'blue' ? 'blue' : 'red';
      broadcastState(room);
      break;

    case 'match:start': {
      if (!player.isHost) return;
      resetPlayersForMatch(room);
      populateInitialLoot(room);
      room.phase = 'countdown';
      room.countdownEndsAt = Date.now() + 3400;
      room.matchEndsAt = null;
      broadcast(room, {
        type: 'match:countdown',
        countdownEndsAt: room.countdownEndsAt,
        serverTime: Date.now(),
      });
      broadcastState(room);
      break;
    }

    case 'match:rematch': {
      if (!player.isHost) return;
      resetPlayersForMatch(room);
      populateInitialLoot(room);
      room.phase = 'lobby';
      room.countdownEndsAt = null;
      room.matchEndsAt = null;
      room.nextAirdropAt = null;
      broadcastState(room);
      break;
    }

    case 'player:move':
      if (Number.isFinite(msg.lat) && Number.isFinite(msg.lng)) {
        player.lat = msg.lat;
        player.lng = msg.lng;
      }
      if (Number.isFinite(msg.heading)) player.heading = msg.heading;
      if (msg.activeWeapon && WEAPONS[msg.activeWeapon]) player.activeWeapon = msg.activeWeapon;
      room.dirty = true;
      break;

    case 'loot:collect': {
      if (room.phase !== 'playing' || !player.alive) return;
      const node = room.loot.get(msg.lootId);
      if (!node) return;
      const dist = haversineDistance(player, node);
      if (dist > LOOT_COLLECT_RADIUS_M) return;

      room.loot.delete(node.id);
      player.lootCollected += 1;
      const now = Date.now();
      let bonusWeapon: WeaponId | undefined;

      switch (node.type) {
        case 'health':
          player.hp = Math.min(player.maxHp, player.hp + 50);
          break;
        case 'shield':
          player.shield = Math.min(player.maxShield, player.shield + 50);
          break;
        case 'ammo':
          player.empCharge = Math.min(100, player.empCharge + 15);
          break;
        case 'damage_boost':
          player.damageBoostUntil = now + 15000;
          break;
        case 'speed_overdrive':
          player.speedBoostUntil = now + 15000;
          break;
        case 'stealth_cloak':
          player.stealthUntil = now + 10000;
          break;
        case 'airdrop':
          bonusWeapon = RARE_WEAPONS[Math.floor(Math.random() * RARE_WEAPONS.length)];
          player.hp = Math.min(player.maxHp, player.hp + 50);
          player.shield = player.maxShield;
          player.damageBoostUntil = now + 15000;
          player.empCharge = 100;
          break;
        default:
          break;
      }

      if (!node.isDropped && !node.isAirdrop) {
        const respawnDelayMs = (30 + Math.random() * 30) * 1000;
        room.pendingRespawns.push({
          at: now + respawnDelayMs,
          forcedType: node.type,
        });
      }

      broadcast(room, {
        type: 'loot:collected',
        lootId: node.id,
        lootType: node.type,
        playerId: player.id,
        playerName: player.name,
        bonusWeapon,
      });
      broadcastState(room);
      break;
    }

    case 'combat:shoot_player': {
      if (room.phase !== 'playing' || !player.alive) return;
      const target = room.players.get(msg.targetId);
      if (!target || !target.alive || target.id === player.id) return;
      if (room.settings.mode === 'tdm' && target.team === player.team) return;

      const w = WEAPONS[msg.weapon] ?? WEAPONS.pulse_blaster;
      const actualDist = haversineDistance(player, target);
      if (actualDist > w.range + 18) return;
      const boost = Date.now() < player.damageBoostUntil ? 1.5 : 1;
      const crit = msg.isCrit ? w.critMultiplier : 1;
      const baseDmg = w.pellets > 1 ? w.damage * Math.max(2, Math.round(w.pellets * (actualDist < 18 ? 1 : 0.6))) : w.damage;
      const dmg = Math.round(baseDmg * boost * crit);
      const headingFromVictim = bearingDegrees(target, player);

      const res = applyDamage(room, target, dmg, player, msg.weapon, msg.isCrit, player.name);

      broadcast(room, {
        type: 'combat:hit',
        targetId: target.id,
        attackerId: player.id,
        attackerName: player.name,
        damage: res.actualDamage,
        isCrit: msg.isCrit,
        shieldBroken: res.shieldBroken,
        eliminated: res.eliminated,
        weapon: msg.weapon,
        headingFromVictim,
      });
      broadcastState(room);
      break;
    }

    case 'combat:emp_pulse': {
      if (room.phase !== 'playing' || !player.alive || player.empCharge < 100) return;
      player.empCharge = 0;
      const affectedIds: string[] = [];
      for (const other of room.players.values()) {
        if (other.id === player.id || !other.alive) continue;
        if (room.settings.mode === 'tdm' && other.team === player.team) continue;
        const d = haversineDistance(player, other);
        if (d <= 35) {
          affectedIds.push(other.id);
          other.shield = 0;
          const res = applyDamage(room, other, 25, player, 'emp', false, player.name);
          broadcast(room, {
            type: 'combat:hit',
            targetId: other.id,
            attackerId: player.id,
            attackerName: player.name,
            damage: res.actualDamage,
            isCrit: false,
            shieldBroken: true,
            eliminated: res.eliminated,
            weapon: 'emp',
            headingFromVictim: bearingDegrees(other, player),
          });
        }
      }
      broadcast(room, {
        type: 'combat:emp',
        attackerId: player.id,
        attackerName: player.name,
        lat: player.lat,
        lng: player.lng,
        affectedIds,
      });
      broadcastState(room);
      break;
    }

    case 'combat:self_damage': {
      if (room.phase !== 'playing' || !player.alive) return;
      const res = applyDamage(room, player, msg.amount, null, msg.weapon ?? 'drone', false, msg.source || 'Holo Drone');
      broadcast(room, {
        type: 'combat:hit',
        targetId: player.id,
        attackerId: 'drone',
        attackerName: msg.source || 'Holo Drone',
        damage: res.actualDamage,
        isCrit: false,
        shieldBroken: res.shieldBroken,
        eliminated: res.eliminated,
        weapon: 'pulse_blaster',
        headingFromVictim: (player.heading + 180) % 360,
      });
      broadcastState(room);
      break;
    }

    case 'combat:add_stat': {
      if (room.phase !== 'playing') return;
      if (typeof msg.kills === 'number' && msg.kills > 0) {
        const k = Math.min(2, Math.round(msg.kills));
        player.kills += k;
        player.streak += k;
        player.bestStreak = Math.max(player.bestStreak, player.streak);
        player.empCharge = Math.min(100, player.empCharge + 22);
        if (room.settings.mode === 'tdm') {
          if (player.team === 'red') room.scores.red += k;
          if (player.team === 'blue') room.scores.blue += k;
        }
        pushKillFeed(room, {
          id: makeId('kf'),
          killerName: player.name,
          killerTeam: player.team,
          victimName: 'Holo Drone',
          victimTeam: player.team === 'red' ? 'blue' : 'red',
          weapon: player.activeWeapon,
          isCrit: false,
          streak: player.streak,
          ts: Date.now(),
        });
      }
      if (typeof msg.damageDealt === 'number' && msg.damageDealt > 0) {
        const dmg = Math.min(250, Math.round(msg.damageDealt));
        player.damageDealt += dmg;
        player.empCharge = Math.min(100, player.empCharge + Math.round(dmg * 0.4));
      }
      if (typeof msg.lootCollected === 'number' && msg.lootCollected > 0) {
        player.lootCollected += 1;
      }
      room.dirty = true;
      break;
    }
  }
}

function leaveCurrentRoom(ws: WebSocket): void {
  const meta = socketMeta.get(ws);
  if (!meta) return;
  socketMeta.delete(ws);

  const room = rooms.get(meta.roomCode);
  if (!room) return;
  room.sockets.delete(meta.playerId);
  room.players.delete(meta.playerId);

  if (room.players.size === 0) {
    rooms.delete(meta.roomCode);
    return;
  }

  if (room.hostId === meta.playerId) {
    const nextHost = Array.from(room.players.values())[0];
    if (nextHost) {
      room.hostId = nextHost.id;
      nextHost.isHost = true;
    }
  }
  broadcastState(room);
}

// Authoritative server tick
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (now - room.lastActivityAt > 30 * 60 * 1000 && room.sockets.size === 0) {
      rooms.delete(code);
      continue;
    }

    if (room.phase === 'countdown' && room.countdownEndsAt && now >= room.countdownEndsAt) {
      room.phase = 'playing';
      room.countdownEndsAt = null;
      room.matchEndsAt = now + room.settings.durationSec * 1000;
      room.nextAirdropAt = now + 45000;
      broadcast(room, { type: 'match:started', matchEndsAt: room.matchEndsAt, serverTime: now });
      room.dirty = true;
    }

    if (room.phase === 'playing') {
      // Handle player respawns
      for (const p of room.players.values()) {
        if (!p.alive && p.respawnAt && now >= p.respawnAt) {
          p.alive = true;
          p.respawnAt = null;
          p.killedBy = null;
          p.hp = p.maxHp;
          p.shield = 50;
          room.dirty = true;
        }
      }

      // Handle loot respawns
      if (room.pendingRespawns.length > 0) {
        const remaining: typeof room.pendingRespawns = [];
        for (const r of room.pendingRespawns) {
          if (now >= r.at) {
            const targetSec =
              room.sectors.length > 0
                ? room.sectors[Math.floor(Math.random() * room.sectors.length)]
                : undefined;
            spawnLootNode(room, r.forcedType, 5, room.settings.arenaRadius * 0.88, false, false, undefined, targetSec);
            room.dirty = true;
          } else {
            remaining.push(r);
          }
        }
        room.pendingRespawns = remaining;
      }

      // Periodic Golden Airdrop event
      if (room.nextAirdropAt && now >= room.nextAirdropAt) {
        room.nextAirdropAt = now + 50000;
        const drop = spawnLootNode(room, 'airdrop', 14, Math.max(24, room.settings.arenaRadius * 0.65), true);
        broadcast(room, { type: 'loot:airdrop', loot: drop });
        room.dirty = true;
      }

      // End match timer
      if (room.matchEndsAt && now >= room.matchEndsAt) {
        room.phase = 'ended';
        room.nextAirdropAt = null;
        broadcast(room, { type: 'match:ended', room: toSnapshot(room) });
        broadcastState(room);
        continue;
      }
    }

    if (room.dirty) {
      broadcastState(room);
    }
  }
}, 200);

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    ws.on('message', (data) => {
      handleMessage(ws, String(data));
    });
    ws.on('close', () => {
      leaveCurrentRoom(ws);
    });
    ws.on('error', () => {
      leaveCurrentRoom(ws);
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8 injects @vite/client and unconditionally calls transport.connect()
    // even with hmr: false / ws: false, hitting a dead :24678 WS behind proxies.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const patched = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled */'
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;'
          );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`NEON STRIKE GO server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
