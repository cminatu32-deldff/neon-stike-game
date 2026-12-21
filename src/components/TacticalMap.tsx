import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  MapPin,
  Navigation,
  Package,
  Radar,
  Radio,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type { ArenaSector, GeoPoint, LootNode, PlayerState, TeamId } from '../types/game';
import { haversineDistance, LOOT_META, metersBetween, offsetGeoPoint, WEAPONS } from '../types/game';

interface TacticalMapProps {
  center: GeoPoint;
  arenaRadius: number;
  sectors: ArenaSector[];
  myLocation: GeoPoint;
  myHeading: number;
  myTeam: TeamId;
  myId: string;
  players: PlayerState[];
  loot: LootNode[];
  gpsMode: 'gps' | 'joystick';
  onToggleGpsMode: () => void;
  onJoystickMove: (eastDelta: number, northDelta: number) => void;
  onCollectLoot: (lootId: string) => void;
  onClose: () => void;
  nearestLoot: { node: LootNode; distance: number } | null;
  speedBoostActive: boolean;
  deployMode?: boolean;
  dropPin?: GeoPoint | null;
  onSelectDropPin?: (pt: GeoPoint) => void;
  onConfirmDeploy?: () => void;
  nextAirdropSec?: number | null;
  currentSectorName?: string | null;
}

export function TacticalMap({
  center,
  arenaRadius,
  sectors,
  myLocation,
  myHeading,
  myTeam,
  myId,
  players,
  loot,
  gpsMode,
  onToggleGpsMode,
  onJoystickMove,
  onCollectLoot,
  onClose,
  nearestLoot,
  speedBoostActive,
  deployMode = false,
  dropPin = null,
  onSelectDropPin,
  onConfirmDeploy,
  nextAirdropSec = null,
  currentSectorName = null,
}: TacticalMapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const [stickOffset, setStickOffset] = useState({ x: 0, y: 0 });
  const stickVecRef = useRef({ x: 0, y: 0 });
  const activePointerRef = useRef<number | null>(null);
  const pingStartedAtRef = useRef<number>(0);
  const [selectedLootId, setSelectedLootId] = useState<string | null>(null);

  const distFromCenter = haversineDistance(center, myLocation);
  const outsideZone = !deployMode && distFromCenter > arenaRadius;

  // Keep latest props in ref for smooth radar animation
  const dataRef = useRef({
    center,
    arenaRadius,
    sectors,
    myLocation,
    myHeading,
    myTeam,
    myId,
    players,
    loot,
    deployMode,
    dropPin,
    selectedLootId,
  });
  dataRef.current = {
    center,
    arenaRadius,
    sectors,
    myLocation,
    myHeading,
    myTeam,
    myId,
    players,
    loot,
    deployMode,
    dropPin,
    selectedLootId,
  };

  // Derive selected sector and nearby loot when choosing a starting drop point
  const activeDropPoint = dropPin ?? center;
  const dropSector = useMemo(() => {
    if (sectors.length === 0) return null;
    let best: ArenaSector = sectors[0];
    let bestD = Infinity;
    for (const s of sectors) {
      const d = haversineDistance(s, activeDropPoint);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }, [activeDropPoint, sectors]);

  const nearbyDropLoot = useMemo(() => {
    if (!deployMode) return [];
    return loot
      .map((node) => ({ node, distance: haversineDistance(activeDropPoint, node) }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 3);
  }, [activeDropPoint, deployMode, loot]);

  const inspectedLoot = useMemo(() => {
    if (!selectedLootId) return null;
    const node = loot.find((l) => l.id === selectedLootId);
    if (!node) return null;
    return { node, distance: haversineDistance(myLocation, node) };
  }, [loot, myLocation, selectedLootId]);

  // Continuous virtual joystick movement loop
  useEffect(() => {
    if (gpsMode !== 'joystick' || deployMode) return;
    let raf = 0;
    let last = performance.now();
    const step = () => {
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const vx = stickVecRef.current.x;
      const vy = stickVecRef.current.y;
      if (Math.hypot(vx, vy) > 0.08) {
        const speed = speedBoostActive ? 14.5 : 8.2;
        onJoystickMove(vx * speed * dt, -vy * speed * dt);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [deployMode, gpsMode, onJoystickMove, speedBoostActive]);

  // High-DPI Pokémon GO-style GPS tactical radar canvas renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let raf = 0;
    const start = performance.now();

    const draw = () => {
      const d = dataRef.current;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const mapRadiusPx = Math.min(w, h) * 0.42;
      const metersPerPx = (d.arenaRadius * (d.deployMode ? 1.1 : 1.16)) / mapRadiusPx;
      const t = (performance.now() - start) / 1000;
      const viewAnchor = d.deployMode ? d.center : d.myLocation;

      ctx.clearRect(0, 0, w, h);

      // Background radial gradient
      const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.72);
      bg.addColorStop(0, '#0b1830');
      bg.addColorStop(0.6, '#060c1b');
      bg.addColorStop(1, '#02050d');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Cyber street/tile grid anchored to arena center
      const originOffset = metersBetween(viewAnchor, d.center);
      const gridStepM = d.arenaRadius >= 250 ? 25 : d.arenaRadius >= 100 ? 15 : 10;
      const gridStepPx = gridStepM / metersPerPx;
      const shiftX = ((originOffset.east / metersPerPx) % gridStepPx + gridStepPx) % gridStepPx;
      const shiftY = ((-originOffset.north / metersPerPx) % gridStepPx + gridStepPx) % gridStepPx;

      ctx.strokeStyle = 'rgba(34, 211, 238, 0.08)';
      ctx.lineWidth = Math.max(1, dpr * 0.75);
      ctx.beginPath();
      for (let x = shiftX - gridStepPx; x < w + gridStepPx; x += gridStepPx) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = shiftY - gridStepPx; y < h + gridStepPx; y += gridStepPx) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();

      // Arena center coords
      const arenaX = cx + originOffset.east / metersPerPx;
      const arenaY = cy - originOffset.north / metersPerPx;
      const arenaPx = d.arenaRadius / metersPerPx;

      // Radial pathways linking outer sectors to Core Hub
      if (d.sectors.length > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.16)';
        ctx.lineWidth = 2.2 * dpr;
        ctx.setLineDash([4 * dpr, 5 * dpr]);
        for (const sec of d.sectors) {
          if (sec.id === 'core') continue;
          const offS = metersBetween(viewAnchor, sec);
          ctx.beginPath();
          ctx.moveTo(arenaX, arenaY);
          ctx.lineTo(cx + offS.east / metersPerPx, cy - offS.north / metersPerPx);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Named Sector Zone circles & crisp labels
      for (const sec of d.sectors) {
        const offS = metersBetween(viewAnchor, sec);
        const sx = cx + offS.east / metersPerPx;
        const sy = cy - offS.north / metersPerPx;
        const sr = sec.radius / metersPerPx;

        const secGrad = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
        secGrad.addColorStop(0, `${sec.color}1e`);
        secGrad.addColorStop(0.75, `${sec.color}0d`);
        secGrad.addColorStop(1, `${sec.color}03`);
        ctx.fillStyle = secGrad;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.strokeStyle = `${sec.color}55`;
        ctx.lineWidth = 1.25 * dpr;
        ctx.setLineDash([4 * dpr, 4 * dpr]);
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Sector nameplate
        ctx.save();
        ctx.fillStyle = sec.color;
        ctx.globalAlpha = d.deployMode ? 0.92 : 0.7;
        ctx.textAlign = 'center';
        ctx.font = `700 ${Math.round(9.5 * dpr)}px "Chakra Petch", sans-serif`;
        ctx.fillText(sec.name.toUpperCase(), sx, sy - sr + 13 * dpr);
        ctx.restore();
      }

      // Arena outer boundary ring centered on host GPS
      ctx.save();
      ctx.strokeStyle = d.deployMode ? 'rgba(34, 211, 238, 0.78)' : 'rgba(34, 211, 238, 0.58)';
      ctx.lineWidth = 2.4 * dpr;
      ctx.setLineDash([9 * dpr, 5 * dpr]);
      ctx.beginPath();
      ctx.arc(arenaX, arenaY, arenaPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Concentric player distance rings in live mode
      if (!d.deployMode) {
        const rings = [
          { m: 15, color: 'rgba(74, 222, 128, 0.42)', label: '15m' },
          { m: 35, color: 'rgba(56, 189, 248, 0.25)', label: '35m' },
        ];
        ctx.font = `600 ${Math.round(10 * dpr)}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'left';
        rings.forEach((r) => {
          const rPx = r.m / metersPerPx;
          if (rPx < 14 * dpr || rPx > mapRadiusPx * 1.4) return;
          ctx.strokeStyle = r.color;
          ctx.lineWidth = 1.2 * dpr;
          ctx.beginPath();
          ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = r.color;
          ctx.fillText(r.label, cx + rPx + 4 * dpr, cy + 3 * dpr);
        });
      }

      // Rotating radar sweep cone
      const sweepOriginX = d.deployMode ? arenaX : cx;
      const sweepOriginY = d.deployMode ? arenaY : cy;
      const sweepAngle = (t * 0.85) % (Math.PI * 2);
      ctx.save();
      ctx.translate(sweepOriginX, sweepOriginY);
      ctx.rotate(sweepAngle);
      const sweepGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, mapRadiusPx * 1.05);
      sweepGrad.addColorStop(0, 'rgba(34, 211, 238, 0.2)');
      sweepGrad.addColorStop(1, 'rgba(34, 211, 238, 0.015)');
      ctx.fillStyle = sweepGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, mapRadiusPx * 1.05, -0.45, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
      ctx.lineWidth = 1.4 * dpr;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(mapRadiusPx * 1.05, 0);
      ctx.stroke();
      ctx.restore();

      // Sonar PING expanding ring
      const pingElapsed = (performance.now() - pingStartedAtRef.current) / 1000;
      if (pingStartedAtRef.current > 0 && pingElapsed < 1.35) {
        const p = pingElapsed / 1.35;
        ctx.save();
        ctx.strokeStyle = `rgba(34, 211, 238, ${(1 - p) * 0.9})`;
        ctx.lineWidth = (3 - p * 2) * dpr;
        ctx.beginPath();
        ctx.arc(sweepOriginX, sweepOriginY, p * arenaPx * 1.15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Loot nodes
      const now = Date.now();
      for (const node of d.loot) {
        const off = metersBetween(viewAnchor, node);
        const lx = cx + off.east / metersPerPx;
        const ly = cy - off.north / metersPerPx;
        const distFromMe = haversineDistance(d.deployMode ? (d.dropPin ?? d.center) : d.myLocation, node);
        const meta = LOOT_META[node.type];
        const inRange = !d.deployMode && distFromMe <= 18;
        const isSelected = d.selectedLootId === node.id;
        const pulse = (Math.sin(t * 4.5 + off.east) + 1) * 0.5;

        // Halo pulse for rare/airdrop, selected, or in-range loot
        if (meta.category === 'weapon' || node.isAirdrop || inRange || isSelected) {
          ctx.strokeStyle = isSelected ? '#ffffff' : meta.color;
          ctx.globalAlpha = node.isAirdrop ? 0.6 + pulse * 0.35 : isSelected ? 0.95 : 0.32 + pulse * 0.4;
          ctx.lineWidth = (node.isAirdrop || isSelected ? 2.5 : 1.5) * dpr;
          ctx.beginPath();
          ctx.arc(lx, ly, (node.isAirdrop ? 16 : isSelected ? 14 : 10) * dpr + pulse * 6 * dpr, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        // Core node diamond/circle
        ctx.fillStyle = meta.color;
        ctx.beginPath();
        if (meta.category === 'weapon' || node.isAirdrop) {
          const s = (node.isAirdrop ? 9.5 : 7.5) * dpr;
          ctx.moveTo(lx, ly - s);
          ctx.lineTo(lx + s, ly);
          ctx.lineTo(lx, ly + s);
          ctx.lineTo(lx - s, ly);
          ctx.closePath();
        } else {
          ctx.arc(lx, ly, 6.2 * dpr, 0, Math.PI * 2);
        }
        ctx.fill();

        ctx.strokeStyle = isSelected ? '#ffffff' : '#050814';
        ctx.lineWidth = (isSelected ? 2.2 : 1.5) * dpr;
        ctx.stroke();

        // Crisp label below node
        ctx.fillStyle = '#f1f5f9';
        ctx.textAlign = 'center';
        ctx.font = `700 ${Math.round(8.8 * dpr)}px "JetBrains Mono", monospace`;
        ctx.fillText(meta.shortLabel, lx, ly + 16 * dpr);
        ctx.fillStyle = inRange ? '#4ade80' : '#94a3b8';
        ctx.font = `500 ${Math.round(8 * dpr)}px "JetBrains Mono", monospace`;
        ctx.fillText(`${Math.round(distFromMe)}m`, lx, ly + 24.5 * dpr);
      }

      // Teammates & Enemies
      for (const pl of d.players) {
        if (pl.id === d.myId || !pl.alive) continue;
        const isAlly = d.myTeam !== 'ffa' && pl.team === d.myTeam;
        if (!isAlly && now < pl.stealthUntil) continue;

        const off = metersBetween(viewAnchor, pl);
        const px = cx + off.east / metersPerPx;
        const py = cy - off.north / metersPerPx;
        const color = pl.team === 'red' ? '#f43f5e' : pl.team === 'blue' ? '#38bdf8' : '#fbbf24';

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px, py, 7 * dpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8 * dpr;
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.font = `600 ${Math.round(9.5 * dpr)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(pl.name, px, py - 11 * dpr);
      }

      if (d.deployMode) {
        // Draw pulsing Drop-In Pin marker
        const targetPin = d.dropPin ?? d.center;
        const offPin = metersBetween(viewAnchor, targetPin);
        const px = cx + offPin.east / metersPerPx;
        const py = cy - offPin.north / metersPerPx;
        const pinPulse = (Math.sin(t * 5) + 1) * 0.5;

        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2 * dpr;
        ctx.globalAlpha = 0.45 + pinPulse * 0.5;
        ctx.beginPath();
        ctx.arc(px, py, (14 + pinPulse * 10) * dpr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;

        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(px, py, 8 * dpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4 * dpr;
        ctx.stroke();

        // Crosshair tick lines on pin
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4 * dpr;
        ctx.beginPath();
        ctx.moveTo(px - 15 * dpr, py);
        ctx.lineTo(px - 10 * dpr, py);
        ctx.moveTo(px + 10 * dpr, py);
        ctx.lineTo(px + 15 * dpr, py);
        ctx.moveTo(px, py - 15 * dpr);
        ctx.lineTo(px, py - 10 * dpr);
        ctx.moveTo(px, py + 10 * dpr);
        ctx.lineTo(px, py + 15 * dpr);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.font = `700 ${Math.round(9.5 * dpr)}px "Chakra Petch", sans-serif`;
        ctx.fillText('DROP POINT', px, py - 18 * dpr);
      } else {
        // Player heading cone
        const rad = ((d.myHeading - 90) * Math.PI) / 180;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rad);
        const coneGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, 56 * dpr);
        coneGrad.addColorStop(0, 'rgba(34, 211, 238, 0.5)');
        coneGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
        ctx.fillStyle = coneGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 56 * dpr, -0.45, 0.45);
        ctx.closePath();
        ctx.fill();

        // Player directional arrow marker
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.moveTo(11 * dpr, 0);
        ctx.lineTo(-8 * dpr, -7 * dpr);
        ctx.lineTo(-4 * dpr, 0);
        ctx.lineTo(-8 * dpr, 7 * dpr);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#050814';
        ctx.lineWidth = 1.6 * dpr;
        ctx.stroke();
        ctx.restore();
      }

      // Compass N indicator at top
      ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
      ctx.textAlign = 'center';
      ctx.font = `700 ${Math.round(12 * dpr)}px "Chakra Petch", sans-serif`;
      ctx.fillText('N', cx, 22 * dpr);

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Handle canvas taps for Drop Pin placement OR Loot inspection
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const mapRadiusPx = Math.min(rect.width, rect.height) * 0.42;
    const metersPerPx = (arenaRadius * (deployMode ? 1.1 : 1.16)) / mapRadiusPx;
    const eastM = (clickX - cx) * metersPerPx;
    const northM = -(clickY - cy) * metersPerPx;

    if (deployMode && onSelectDropPin) {
      const dist = Math.hypot(eastM, northM);
      const maxR = arenaRadius * 0.9;
      const scale = dist > maxR ? maxR / dist : 1;
      onSelectDropPin(offsetGeoPoint(center, eastM * scale, northM * scale));
      pingStartedAtRef.current = performance.now();
      return;
    }

    // Normal mode: check if tapped near any loot node
    const anchor = myLocation;
    let closest: { id: string; pxDist: number } | null = null;
    for (const node of loot) {
      const off = metersBetween(anchor, node);
      const lx = cx + off.east / metersPerPx;
      const ly = cy - off.north / metersPerPx;
      const pxDist = Math.hypot(clickX - lx, clickY - ly);
      if (pxDist <= 28 && (!closest || pxDist < closest.pxDist)) {
        closest = { id: node.id, pxDist };
      }
    }
    setSelectedLootId(closest ? closest.id : null);
  };

  // Virtual joystick touch/mouse handling
  const updateStick = (clientX: number, clientY: number) => {
    const base = stickBaseRef.current;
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
    setStickOffset({ x: ox, y: oy });
    stickVecRef.current = { x: ox / maxR, y: oy / maxR };
  };

  const resetStick = () => {
    activePointerRef.current = null;
    setStickOffset({ x: 0, y: 0 });
    stickVecRef.current = { x: 0, y: 0 };
  };

  const cardLoot = inspectedLoot ?? nearestLoot;
  const cardMeta = cardLoot ? LOOT_META[cardLoot.node.type] : null;
  const cardWeapon =
    cardLoot && cardMeta?.category === 'weapon' ? WEAPONS[cardLoot.node.type as keyof typeof WEAPONS] : null;
  const canCollect = !deployMode && cardLoot && cardLoot.distance <= 18;

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#050a18]">
      {/* Top tactical map header */}
      <div className="pt-safe px-4 pb-3 flex items-center justify-between gap-2 bg-slate-950/92 border-b border-cyan-500/20 z-10">
        <div className="min-w-0">
          <div className="font-display text-lg font-bold tracking-wider text-cyan-300 leading-tight flex items-center gap-2">
            {deployMode ? <MapPin className="w-4 h-4 shrink-0" /> : <Radio className="w-4 h-4 shrink-0" />}
            <span className="truncate">{deployMode ? 'Select Starting Drop' : 'Tactical Sector Map'}</span>
          </div>
          <div className="text-xs text-slate-400 font-mono-tech tabular-nums truncate">
            {deployMode
              ? `Tap inside ring · ${sectors.length} sectors · ${loot.length} drops`
              : `${currentSectorName ? `${currentSectorName} · ` : ''}${loot.length} drops${
                  nextAirdropSec !== null ? ` · Drop ${nextAirdropSec}s` : ''
                }`}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => {
              pingStartedAtRef.current = performance.now();
            }}
            className="min-h-[40px] px-2.5 rounded-lg text-xs font-mono-tech font-bold bg-slate-900 border border-cyan-500/40 text-cyan-300 flex items-center gap-1 active:scale-95 transition-transform"
            aria-label="Sonar Ping"
          >
            <Radar className="w-3.5 h-3.5" />
            PING
          </button>
          {!deployMode && (
            <>
              <button
                onClick={onToggleGpsMode}
                className={`min-h-[40px] px-2.5 rounded-lg text-xs font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 border ${
                  gpsMode === 'joystick'
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                <Navigation className="w-3.5 h-3.5" />
                {gpsMode === 'joystick' ? 'Stick' : 'GPS'}
              </button>
              <button
                onClick={onClose}
                className="min-h-[44px] min-w-[44px] rounded-lg bg-slate-900 border border-slate-700 text-slate-200 flex items-center justify-center hover:bg-slate-800 active:scale-95 transition-transform"
                aria-label="Return to AR View"
              >
                <X className="w-5 h-5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main radar canvas */}
      <div className="relative flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className={`w-full h-full block ${deployMode ? 'cursor-crosshair' : 'cursor-pointer'}`}
        />

        {/* Outside zone warning */}
        {outsideZone && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-lg bg-rose-950/90 border border-rose-500 text-rose-200 text-xs font-display font-bold tracking-wider flex items-center gap-2 whitespace-nowrap">
            <ShieldAlert className="w-4 h-4 text-rose-400" />
            RETURN TO ARENA ({Math.round(distFromCenter - arenaRadius)}m OUT)
          </div>
        )}

        {/* Compact legend top-left */}
        <div className="absolute top-3 left-3 px-2.5 py-2 rounded-lg bg-slate-950/82 border border-slate-700/60 text-[10px] font-mono-tech text-slate-300 space-y-1 pointer-events-none">
          <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#22c55e] inline-block" /> Medkit</div>
          <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#38bdf8] inline-block" /> Shield</div>
          <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rotate-45 bg-[#fb923c] inline-block" /> Sector Gun</div>
          <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rotate-45 bg-[#fbbf24] inline-block" /> Airdrop</div>
        </div>

        {/* Deploy-in starting position banner */}
        {deployMode ? (
          <div className="absolute bottom-5 left-4 right-4 pb-safe flex flex-col gap-2.5 pointer-events-auto">
            <div className="p-3.5 rounded-2xl bg-slate-950/94 border border-cyan-500/40 shadow-[0_0_28px_rgba(34,211,238,0.18)]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-mono-tech tracking-wider text-cyan-300 uppercase">
                    Drop Sector
                  </div>
                  <div
                    className="font-display font-bold text-lg tracking-wide leading-tight"
                    style={{ color: dropSector?.color ?? '#22d3ee' }}
                  >
                    {dropSector?.name ?? 'Core Hub'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-mono-tech text-slate-400">STARTER</div>
                  <div className="text-xs font-display font-bold text-white">MX-9 Pistol</div>
                </div>
              </div>

              {nearbyDropLoot.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {nearbyDropLoot.map(({ node, distance }) => {
                    const meta = LOOT_META[node.type];
                    return (
                      <span
                        key={node.id}
                        className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700/80 text-[10px] font-mono-tech"
                        style={{ color: meta.color }}
                      >
                        {meta.shortLabel} {Math.round(distance)}m
                      </span>
                    );
                  })}
                </div>
              )}

              <button
                onClick={onConfirmDeploy}
                className="mt-3 w-full min-h-[48px] rounded-xl bg-cyan-400 text-slate-950 font-display font-bold text-sm tracking-widest flex items-center justify-center gap-2 shadow-[0_0_22px_rgba(34,211,238,0.55)] active:scale-95 transition-transform"
              >
                <Sparkles className="w-4 h-4" />
                DROP IN
              </button>
            </div>
          </div>
        ) : (
          /* Nearest or Inspected loot card & Virtual Joystick */
          <div className="absolute bottom-5 left-4 right-4 pb-safe flex items-end justify-between gap-3 pointer-events-none">
            <div className="flex-1 max-w-[244px] pointer-events-auto">
              {cardLoot && cardMeta ? (
                <div className="p-3 rounded-xl bg-slate-950/92 border border-slate-700/80 relative">
                  {inspectedLoot && (
                    <button
                      onClick={() => setSelectedLootId(null)}
                      className="absolute top-2 right-2 w-6 h-6 rounded-md bg-slate-800 text-slate-300 flex items-center justify-center"
                      aria-label="Close item card"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-mono-tech pr-6">
                    {cardLoot.node.sectorName ? `${cardLoot.node.sectorName} · ` : ''}
                    {Math.round(cardLoot.distance)}m
                  </div>
                  <div className="font-display font-bold text-sm mt-0.5 truncate" style={{ color: cardMeta.color }}>
                    {cardMeta.label}
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    {cardWeapon
                      ? `${cardWeapon.damage * cardWeapon.pellets} DMG · ${cardWeapon.clipSize} mag · ${cardWeapon.code}`
                      : cardMeta.effectText}
                  </div>
                  {canCollect && (
                    <button
                      onClick={() => {
                        onCollectLoot(cardLoot.node.id);
                        setSelectedLootId(null);
                      }}
                      className="mt-2.5 w-full min-h-[44px] rounded-lg font-display font-bold text-sm tracking-wider text-slate-950 flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
                      style={{
                        backgroundColor: cardMeta.color,
                        boxShadow: `0 0 18px ${cardMeta.color}88`,
                      }}
                    >
                      <Package className="w-4 h-4" />
                      COLLECT
                    </button>
                  )}
                </div>
              ) : (
                <div className="px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-400">
                  Tap any marker to inspect...
                </div>
              )}
            </div>

            {gpsMode === 'joystick' && (
              <div className="flex flex-col items-center gap-1.5 pointer-events-auto">
                <div
                  ref={stickBaseRef}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    activePointerRef.current = e.pointerId;
                    updateStick(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (activePointerRef.current !== e.pointerId) return;
                    updateStick(e.clientX, e.clientY);
                  }}
                  onPointerUp={resetStick}
                  onPointerCancel={resetStick}
                  className="relative w-28 h-28 rounded-full bg-slate-950/85 border-2 border-cyan-400/50 touch-none flex items-center justify-center"
                >
                  <div className="w-20 h-20 rounded-full border border-cyan-500/20 pointer-events-none" />
                  <div
                    className="absolute w-11 h-11 rounded-full bg-cyan-400/90 border-2 border-white/80 shadow-[0_0_16px_rgba(34,211,238,0.6)] pointer-events-none"
                    style={{
                      transform: `translate(${stickOffset.x}px, ${stickOffset.y}px)`,
                    }}
                  />
                </div>
                <span className="text-[10px] font-mono-tech text-cyan-300 tracking-wider">WALK STICK</span>
              </div>
            )}
          </div>
        )}

        {/* Floating return-to-AR button bottom right when joystick is off */}
        {!deployMode && gpsMode !== 'joystick' && (
          <button
            onClick={onClose}
            className="absolute bottom-5 right-4 pb-safe min-h-[48px] px-4 rounded-xl bg-cyan-500 text-slate-950 font-display font-bold text-sm tracking-wider flex items-center gap-2 shadow-lg shadow-cyan-500/30 active:scale-95 transition-transform"
          >
            <Crosshair className="w-4 h-4" />
            AR VIEW
          </button>
        )}
      </div>
    </div>
  );
}
