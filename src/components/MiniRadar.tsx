import { useEffect, useRef } from 'react';
import type { ArenaSector, GeoPoint, LootNode, PlayerState, TeamId } from '../types/game';
import { LOOT_META, metersBetween } from '../types/game';

interface MiniRadarProps {
  center: GeoPoint;
  arenaRadius: number;
  myLocation: GeoPoint;
  myHeading: number;
  myTeam: TeamId;
  myId: string;
  players: PlayerState[];
  loot: LootNode[];
  sectors?: ArenaSector[];
  onClick: () => void;
}

export function MiniRadar({
  center,
  arenaRadius,
  myLocation,
  myHeading,
  myTeam,
  myId,
  players,
  loot,
  sectors,
  onClick,
}: MiniRadarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dataRef = useRef({ center, arenaRadius, myLocation, myHeading, myTeam, myId, players, loot, sectors });
  dataRef.current = { center, arenaRadius, myLocation, myHeading, myTeam, myId, players, loot, sectors };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let raf = 0;

    const render = () => {
      const d = dataRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const size = canvas.width;
      const c = size / 2;
      const r = c - 4;
      const rangeM = Math.max(40, Math.min(d.arenaRadius * 0.9, 95));
      const scale = r / rangeM;
      const now = Date.now();

      ctx.clearRect(0, 0, size, size);

      ctx.save();
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = 'rgba(4, 10, 24, 0.84)';
      ctx.fillRect(0, 0, size, size);

      // Distance rings
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(c, c, r * 0.5, 0, Math.PI * 2);
      ctx.stroke();

      // Rotate relative to player heading
      ctx.translate(c, c);
      ctx.rotate((-d.myHeading * Math.PI) / 180);

      // Named sector subtle rings
      if (d.sectors && d.sectors.length > 0) {
        for (const sec of d.sectors) {
          const offS = metersBetween(d.myLocation, sec);
          ctx.fillStyle = `${sec.color}16`;
          ctx.beginPath();
          ctx.arc(offS.east * scale, -offS.north * scale, sec.radius * scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Arena boundary
      const offC = metersBetween(d.myLocation, d.center);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(offC.east * scale, -offC.north * scale, d.arenaRadius * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Loot blips
      for (const node of d.loot) {
        const off = metersBetween(d.myLocation, node);
        const x = off.east * scale;
        const y = -off.north * scale;
        const dist = Math.hypot(x, y);
        const clampScale = dist > r - 6 ? (r - 6) / dist : 1;
        const meta = LOOT_META[node.type];
        ctx.fillStyle = meta.color;
        ctx.beginPath();
        ctx.arc(x * clampScale, y * clampScale, node.isAirdrop ? 5.5 : 3.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Players
      for (const pl of d.players) {
        if (pl.id === d.myId || !pl.alive) continue;
        const isAlly = d.myTeam !== 'ffa' && pl.team === d.myTeam;
        if (!isAlly && now < pl.stealthUntil) continue;
        const off = metersBetween(d.myLocation, pl);
        const x = off.east * scale;
        const y = -off.north * scale;
        const dist = Math.hypot(x, y);
        const clampScale = dist > r - 6 ? (r - 6) / dist : 1;
        ctx.fillStyle = pl.team === 'red' ? '#f43f5e' : pl.team === 'blue' ? '#38bdf8' : '#fbbf24';
        ctx.beginPath();
        ctx.arc(x * clampScale, y * clampScale, 4.6, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      // Forward cone + player center dot
      ctx.fillStyle = 'rgba(34, 211, 238, 0.25)';
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.arc(c, c, r * 0.42, -Math.PI / 2 - 0.42, -Math.PI / 2 + 0.42);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.moveTo(c, c - 7);
      ctx.lineTo(c + 5, c + 5);
      ctx.lineTo(c, c + 2);
      ctx.lineTo(c - 5, c + 5);
      ctx.closePath();
      ctx.fill();

      // Outer border ring
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.stroke();

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <button
      onClick={onClick}
      aria-label="Open Tactical GPS Map"
      className="relative w-[84px] h-[84px] rounded-full overflow-hidden active:scale-95 transition-transform pointer-events-auto"
    >
      <canvas ref={canvasRef} width={168} height={168} className="w-full h-full block" />
    </button>
  );
}
