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
  WeaponId,
} from '../types/game';
import { bearingDegrees, haversineDistance, offsetGeoPoint } from '../types/game';

const LOOT_COLLECT_RADIUS_M = 24;
const DEFAULT_CENTER: GeoPoint = { lat: 37.7749, lng: -122.4194 };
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

function makeId(prefix = 'loc'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

function randomGeoInRadius(center: GeoPoint, minM: number, maxM: number): GeoPoint {
  const angle = Math.random() * Math.PI * 2;
  const dist = minM + Math.sqrt(Math.random()) * Math.max(1, maxM - minM);
  return offsetGeoPoint(center, Math.cos(angle) * dist, Math.sin(angle) * dist);
}

function buildArenaSectors(center: GeoPoint, radius: number): ArenaSector[] {
  const offset = radius * 0.56;
  const zoneR = radius * 0.36;
  const defs = [
    { id: 'core', name: 'Core Hub', shortName: 'CORE', color: '#22d3ee', e: 0, n: 0, r: radius * 0.3 },
    { id: 'north', name: 'North Plaza', shortName: 'NORTH', color: '#38bdf8', e: 0, n: offset, r: zoneR },
    { id: 'east', name: 'East Overpass', shortName: 'EAST', color: '#fb923c', e: offset, n: 0, r: zoneR },
    { id: 'south', name: 'South Dock', shortName: 'SOUTH', color: '#4ade80', e: 0, n: -offset, r: zoneR },
    { id: 'west', name: 'West Tower', shortName: 'WEST', color: '#c084fc', e: -offset, n: 0, r: zoneR },
  ];
  return defs.map((d) => {
    const pos = offsetGeoPoint(center, d.e, d.n);
    return {
      id: d.id,
      name: d.name,
      shortName: d.shortName,
      color: d.color,
      lat: pos.lat,
      lng: pos.lng,
      radius: d.r,
    };
  });
}

function findNearestSector(sectors: ArenaSector[], point: GeoPoint): ArenaSector | undefined {
  let best: ArenaSector | undefined;
  let bestD = Infinity;
  for (const s of sectors) {
    const d = haversineDistance(s, point);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

interface PendingRespawn {
  type: LootType;
  at: number;
  sectorId?: string;
}

export class LocalGameEngine {
  private onMessage: (msg: ServerMessage) => void;
  private timer: number | null = null;
  private phase: MatchPhase = 'lobby';
  private code = 'SOLO';
  private settings: RoomSettings = { mode: 'tdm', durationSec: 180, respawnSec: 5, arenaRadius: 100 };
  private center: GeoPoint = DEFAULT_CENTER;
  private sectors: ArenaSector[] = [];
  private player: PlayerState | null = null;
  private loot: LootNode[] = [];
  private pendingRespawns: PendingRespawn[] = [];
  private killFeed: KillFeedItem[] = [];
  private scores = { red: 0, blue: 0 };
  private countdownEndsAt: number | null = null;
  private matchEndsAt: number | null = null;
  private nextAirdropAt: number | null = null;
  private dirty = false;

  constructor(onMessage: (msg: ServerMessage) => void) {
    this.onMessage = onMessage;
  }

  public isActive(): boolean {
    return this.player !== null;
  }

  public stop(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    this.player = null;
    this.loot = [];
    this.pendingRespawns = [];
    this.killFeed = [];
    this.phase = 'lobby';
    this.countdownEndsAt = null;
    this.matchEndsAt = null;
    this.nextAirdropAt = null;
    this.dirty = false;
  }

  private ensureTick(): void {
    if (this.timer !== null) return;
    this.timer = window.setInterval(() => this.tick(), 200);
  }

  private snapshot(): RoomSnapshot {
    return {
      code: this.code,
      phase: this.phase,
      settings: { ...this.settings },
      center: { ...this.center },
      hostId: this.player?.id ?? 'solo_player',
      countdownEndsAt: this.countdownEndsAt,
      matchEndsAt: this.matchEndsAt,
      nextAirdropAt: this.nextAirdropAt,
      serverTime: Date.now(),
      scores: { ...this.scores },
      sectors: this.sectors,
      players: this.player ? [{ ...this.player }] : [],
      loot: this.loot.map((l) => ({ ...l })),
      killFeed: this.killFeed.slice(0, 12),
    };
  }

  private emitState(withYouId = false): void {
    this.dirty = false;
    this.onMessage({
      type: 'room:state',
      room: this.snapshot(),
      youId: withYouId ? this.player?.id : undefined,
    });
  }

  private spawnLoot(
    type?: LootType,
    minM = 6,
    maxM?: number,
    isAirdrop = false,
    isDropped = false,
    exactPos?: GeoPoint,
    targetSector?: ArenaSector
  ): LootNode {
    const chosen: LootType = type ?? LOOT_POOL[Math.floor(Math.random() * LOOT_POOL.length)];
    const anchor = targetSector ?? this.center;
    const radius = maxM ?? (targetSector ? targetSector.radius * 0.86 : this.settings.arenaRadius * 0.85);
    const minGap = Math.max(9, Math.min(18, this.settings.arenaRadius * 0.14));

    let pos = exactPos;
    if (!pos) {
      for (let i = 0; i < 16; i++) {
        const candidate = randomGeoInRadius(anchor, minM, Math.max(minM + 2, radius));
        if (haversineDistance(this.center, candidate) > this.settings.arenaRadius * 0.94) continue;
        if (this.loot.every((l) => haversineDistance(l, candidate) >= minGap)) {
          pos = candidate;
          break;
        }
      }
      pos = pos ?? randomGeoInRadius(anchor, minM, Math.max(minM + 2, radius));
    }

    const sector = targetSector ?? findNearestSector(this.sectors, pos);
    const node: LootNode = {
      id: makeId('loot'),
      type: chosen,
      lat: pos.lat,
      lng: pos.lng,
      sectorId: sector?.id,
      sectorName: sector?.name,
      spawnedAt: Date.now(),
      isAirdrop,
      isDropped,
    };
    this.loot.push(node);
    return node;
  }

  private populateInitialLoot(): void {
    this.sectors = buildArenaSectors(this.center, this.settings.arenaRadius);
    this.loot = [];
    this.pendingRespawns = [];

    const sectorLoadouts: Record<string, LootType[]> = {
      core: ['assault_rifle', 'shield', 'damage_boost'],
      north: ['rail_sniper', 'health', 'ammo'],
      east: ['scatter_shotgun', 'health', 'speed_overdrive'],
      south: ['plasma_cannon', 'shield', 'health'],
      west: ['burst_smg', 'stealth_cloak', 'ammo'],
    };

    for (const sector of this.sectors) {
      const items = sectorLoadouts[sector.id] ?? ['health', 'ammo'];
      items.forEach((itemType, idx) => {
        this.spawnLoot(itemType, idx === 0 ? 3 : 6, sector.radius * 0.88, false, false, undefined, sector);
      });
    }

    const extraCount = this.settings.arenaRadius >= 250 ? 10 : this.settings.arenaRadius >= 100 ? 5 : 2;
    for (let i = 0; i < extraCount; i++) {
      const sec = this.sectors[i % this.sectors.length];
      const t: LootType = i % 3 === 0 ? 'health' : i % 3 === 1 ? 'shield' : 'ammo';
      this.spawnLoot(t, 5, sec.radius * 0.9, false, false, undefined, sec);
    }
  }

  private resetPlayerForMatch(): void {
    if (!this.player) return;
    this.scores = { red: 0, blue: 0 };
    this.killFeed = [];
    Object.assign(this.player, {
      hp: 100,
      maxHp: 100,
      shield: 50,
      maxShield: 75,
      alive: true,
      respawnAt: null,
      killedBy: null,
      kills: 0,
      deaths: 0,
      damageDealt: 0,
      lootCollected: 0,
      streak: 0,
      bestStreak: 0,
      activeWeapon: 'pulse_blaster' as WeaponId,
      damageBoostUntil: 0,
      speedBoostUntil: 0,
      stealthUntil: 0,
      empCharge: 25,
    });
  }

  private startMatch(skipToPlaying = false): void {
    if (!this.player) return;
    this.populateInitialLoot();
    this.resetPlayerForMatch();
    const now = Date.now();
    if (skipToPlaying) {
      this.phase = 'playing';
      this.countdownEndsAt = null;
      this.matchEndsAt = now + this.settings.durationSec * 1000;
      this.nextAirdropAt = now + 45000;
      this.emitState();
      this.onMessage({ type: 'match:started', matchEndsAt: this.matchEndsAt, serverTime: now });
      return;
    }
    this.phase = 'countdown';
    this.countdownEndsAt = now + 3200;
    this.matchEndsAt = null;
    this.nextAirdropAt = null;
    this.emitState();
    this.onMessage({ type: 'match:countdown', countdownEndsAt: this.countdownEndsAt, serverTime: now });
  }

  private tick(): void {
    if (!this.player) return;
    const now = Date.now();

    if (this.phase === 'countdown' && this.countdownEndsAt && now >= this.countdownEndsAt) {
      this.phase = 'playing';
      this.countdownEndsAt = null;
      this.matchEndsAt = now + this.settings.durationSec * 1000;
      this.nextAirdropAt = now + 45000;
      this.dirty = true;
      this.onMessage({ type: 'match:started', matchEndsAt: this.matchEndsAt, serverTime: now });
    }

    if (this.phase === 'playing') {
      if (!this.player.alive && this.player.respawnAt && now >= this.player.respawnAt) {
        this.player.alive = true;
        this.player.respawnAt = null;
        this.player.killedBy = null;
        this.player.hp = this.player.maxHp;
        this.player.shield = 50;
        this.dirty = true;
      }

      if (this.nextAirdropAt && now >= this.nextAirdropAt) {
        const drop = this.spawnLoot('airdrop', 10, this.settings.arenaRadius * 0.55, true, false);
        this.nextAirdropAt = now + 45000;
        this.dirty = true;
        this.onMessage({ type: 'loot:airdrop', loot: { ...drop } });
      }

      const ready = this.pendingRespawns.filter((r) => now >= r.at);
      if (ready.length > 0) {
        this.pendingRespawns = this.pendingRespawns.filter((r) => now < r.at);
        for (const r of ready) {
          const sec = this.sectors.find((s) => s.id === r.sectorId);
          this.spawnLoot(r.type, 5, sec ? sec.radius * 0.88 : this.settings.arenaRadius * 0.8, false, false, undefined, sec);
        }
        this.dirty = true;
      }

      if (this.matchEndsAt && now >= this.matchEndsAt) {
        this.phase = 'ended';
        this.matchEndsAt = null;
        this.nextAirdropAt = null;
        this.emitState();
        this.onMessage({ type: 'match:ended', room: this.snapshot() });
        return;
      }
    }

    if (this.dirty) {
      this.emitState();
    }
  }

  public send(msg: ClientMessage, autoStart = false): void {
    const now = Date.now();
    switch (msg.type) {
      case 'room:create': {
        this.code = 'SOLO';
        this.center = { lat: msg.center.lat, lng: msg.center.lng };
        this.settings = { ...msg.settings };
        this.phase = 'lobby';
        const id = makeId('p');
        const cleanedName = String(msg.name || '').trim().slice(0, 14) || 'Striker';
        this.player = {
          id,
          name: cleanedName,
          team: msg.team,
          isHost: true,
          lat: this.center.lat,
          lng: this.center.lng,
          heading: 0,
          hp: 100,
          maxHp: 100,
          shield: 50,
          maxShield: 75,
          alive: true,
          respawnAt: null,
          killedBy: null,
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
        this.populateInitialLoot();
        this.ensureTick();
        this.emitState(true);
        if (autoStart) {
          this.startMatch(false);
        }
        break;
      }

      case 'room:update_settings':
        if (!this.player) return;
        this.settings = { ...this.settings, ...msg.settings };
        this.populateInitialLoot();
        this.emitState();
        break;

      case 'room:switch_team':
        if (!this.player) return;
        this.player.team = msg.team;
        this.emitState();
        break;

      case 'room:leave':
        this.stop();
        break;

      case 'match:start':
      case 'match:rematch':
        this.startMatch(false);
        break;

      case 'player:move':
        if (!this.player) return;
        this.player.lat = msg.lat;
        this.player.lng = msg.lng;
        this.player.heading = msg.heading;
        this.player.activeWeapon = msg.activeWeapon;
        this.dirty = true;
        break;

      case 'loot:collect': {
        if (!this.player || !this.player.alive || this.phase !== 'playing') return;
        const idx = this.loot.findIndex((l) => l.id === msg.lootId);
        if (idx === -1) return;
        const node = this.loot[idx];
        const dist = haversineDistance(this.player, node);
        if (dist > LOOT_COLLECT_RADIUS_M) return;

        this.loot.splice(idx, 1);
        this.player.lootCollected += 1;
        this.player.empCharge = Math.min(100, this.player.empCharge + 10);

        let bonusWeapon: WeaponId | undefined;
        switch (node.type) {
          case 'health':
            this.player.hp = Math.min(this.player.maxHp, this.player.hp + 50);
            break;
          case 'shield':
            this.player.shield = Math.min(this.player.maxShield, this.player.shield + 50);
            break;
          case 'damage_boost':
            this.player.damageBoostUntil = Math.max(this.player.damageBoostUntil, now) + 15000;
            break;
          case 'speed_overdrive':
            this.player.speedBoostUntil = Math.max(this.player.speedBoostUntil, now) + 15000;
            break;
          case 'stealth_cloak':
            this.player.stealthUntil = Math.max(this.player.stealthUntil, now) + 12000;
            break;
          case 'airdrop':
            this.player.hp = this.player.maxHp;
            this.player.shield = this.player.maxShield;
            this.player.damageBoostUntil = now + 20000;
            this.player.empCharge = 100;
            bonusWeapon = RARE_WEAPONS[Math.floor(Math.random() * RARE_WEAPONS.length)];
            break;
          default:
            break;
        }

        if (!node.isAirdrop && !node.isDropped) {
          this.pendingRespawns.push({
            type: node.type,
            at: now + 32000 + Math.random() * 16000,
            sectorId: node.sectorId,
          });
        }

        this.emitState();
        this.onMessage({
          type: 'loot:collected',
          lootId: node.id,
          lootType: node.type,
          playerId: this.player.id,
          playerName: this.player.name,
          bonusWeapon,
        });
        break;
      }

      case 'combat:emp_pulse':
        if (!this.player || !this.player.alive || this.phase !== 'playing') return;
        if (this.player.empCharge < 100) return;
        this.player.empCharge = 0;
        this.emitState();
        this.onMessage({
          type: 'combat:emp',
          attackerId: this.player.id,
          attackerName: this.player.name,
          lat: msg.lat,
          lng: msg.lng,
          affectedIds: [],
        });
        break;

      case 'combat:self_damage': {
        if (!this.player || !this.player.alive || this.phase !== 'playing') return;
        const dmg = Math.max(1, Math.min(80, Math.round(msg.amount)));
        let remaining = dmg;
        let shieldBroken = false;
        if (this.player.shield > 0) {
          const absorbed = Math.min(this.player.shield, remaining);
          this.player.shield -= absorbed;
          remaining -= absorbed;
          if (this.player.shield === 0) shieldBroken = true;
        }
        if (remaining > 0) {
          this.player.hp = Math.max(0, this.player.hp - remaining);
        }
        let eliminated = false;
        if (this.player.hp <= 0) {
          eliminated = true;
          this.player.alive = false;
          this.player.deaths += 1;
          this.player.streak = 0;
          this.player.killedBy = msg.source;
          this.player.respawnAt = now + this.settings.respawnSec * 1000;
          this.killFeed.unshift({
            id: makeId('kf'),
            killerName: msg.source,
            killerTeam: this.player.team === 'red' ? 'blue' : 'red',
            victimName: this.player.name,
            victimTeam: this.player.team,
            weapon: msg.weapon ?? 'drone',
            isCrit: false,
            streak: 0,
            ts: now,
          });
          this.killFeed = this.killFeed.slice(0, 12);
          if (this.player.team === 'red') this.scores.blue += 1;
          else if (this.player.team === 'blue') this.scores.red += 1;
          this.spawnLoot('health', 0, 0, false, true, { lat: this.player.lat, lng: this.player.lng });
        }

        const headingFromVictim =
          (bearingDegrees(this.player, offsetGeoPoint(this.player, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20)) +
            360) %
          360;
        this.emitState();
        this.onMessage({
          type: 'combat:hit',
          attackerId: 'sim_drone',
          attackerName: msg.source,
          targetId: this.player.id,
          damage: dmg,
          isCrit: false,
          eliminated,
          weapon: msg.weapon ?? 'pulse_blaster',
          shieldBroken,
          headingFromVictim,
        });
        break;
      }

      case 'combat:add_stat': {
        if (!this.player || this.phase !== 'playing') return;
        if (msg.kills) {
          this.player.kills += msg.kills;
          this.player.empCharge = Math.min(100, this.player.empCharge + msg.kills * 22);
          if (this.player.team === 'red') this.scores.red += msg.kills;
          else if (this.player.team === 'blue') this.scores.blue += msg.kills;
          this.killFeed.unshift({
            id: makeId('kf'),
            killerName: this.player.name,
            killerTeam: this.player.team,
            victimName: 'AR Drone',
            victimTeam: this.player.team === 'red' ? 'blue' : 'red',
            weapon: this.player.activeWeapon,
            isCrit: false,
            streak: this.player.streak,
            ts: now,
          });
          this.killFeed = this.killFeed.slice(0, 12);
        }
        if (msg.damageDealt) {
          this.player.damageDealt += Math.round(msg.damageDealt);
          this.player.empCharge = Math.min(100, this.player.empCharge + Math.min(15, msg.damageDealt * 0.12));
        }
        if (msg.lootCollected) {
          this.player.lootCollected += msg.lootCollected;
        }
        if (msg.streak && msg.streak > this.player.streak) {
          this.player.streak = msg.streak;
          this.player.bestStreak = Math.max(this.player.bestStreak, this.player.streak);
        }
        this.dirty = true;
        break;
      }

      default:
        break;
    }
  }
}
