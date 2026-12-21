import { Award, RotateCcw, Trophy } from 'lucide-react';
import type { RoomSnapshot } from '../types/game';

interface PostMatchProps {
  room: RoomSnapshot;
  youId: string;
  onPlayAgain: () => void;
  onLeave: () => void;
}

export function PostMatch({ room, youId, onPlayAgain, onLeave }: PostMatchProps) {
  const me = room.players.find((p) => p.id === youId);
  const isHost = Boolean(me?.isHost);

  const sorted = [...room.players].sort((a, b) => {
    if (b.kills !== a.kills) return b.kills - a.kills;
    if (b.damageDealt !== a.damageDealt) return b.damageDealt - a.damageDealt;
    return a.deaths - b.deaths;
  });

  const mvp = sorted[0];

  let bannerTitle = 'MATCH COMPLETE';
  let bannerColor = '#22d3ee';
  if (room.settings.mode === 'tdm') {
    if (room.scores.red > room.scores.blue) {
      bannerTitle = 'RED TEAM VICTORY';
      bannerColor = '#f43f5e';
    } else if (room.scores.blue > room.scores.red) {
      bannerTitle = 'BLUE TEAM VICTORY';
      bannerColor = '#38bdf8';
    } else {
      bannerTitle = 'DRAW MATCH';
      bannerColor = '#fbbf24';
    }
  } else if (mvp) {
    bannerTitle = `${mvp.name.toUpperCase()} WINS`;
    bannerColor = '#fbbf24';
  }

  return (
    <div className="fixed inset-0 z-30 bg-[#040712]/95 overflow-y-auto pt-safe pb-safe px-4 flex flex-col">
      <div className="max-w-md w-full mx-auto flex flex-col gap-4 py-5 flex-1">
        {/* Victory banner */}
        <div
          className="rounded-2xl p-5 text-center border bg-slate-950/90"
          style={{ borderColor: `${bannerColor}88`, boxShadow: `0 0 36px ${bannerColor}22` }}
        >
          <Trophy className="w-10 h-10 mx-auto mb-2" style={{ color: bannerColor }} />
          <div className="font-display text-2xl sm:text-3xl font-bold tracking-wider" style={{ color: bannerColor }}>
            {bannerTitle}
          </div>
          {room.settings.mode === 'tdm' && (
            <div className="mt-2 font-display text-xl font-bold tabular-nums flex items-center justify-center gap-4">
              <span className="text-rose-400">RED {room.scores.red}</span>
              <span className="text-slate-600">·</span>
              <span className="text-sky-400">{room.scores.blue} BLUE</span>
            </div>
          )}
        </div>

        {/* MVP spotlight */}
        {mvp && (
          <div className="rounded-xl p-3.5 bg-amber-500/10 border border-amber-400/50 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <Award className="w-6 h-6 text-amber-300 shrink-0" />
              <div className="min-w-0">
                <div className="text-[10px] font-mono-tech text-amber-300 tracking-wider">MATCH MVP</div>
                <div className="font-display font-bold text-base text-white truncate">{mvp.name}</div>
              </div>
            </div>
            <div className="text-right font-mono-tech text-xs text-amber-200 tabular-nums shrink-0">
              <div>{mvp.kills} K · {mvp.damageDealt} DMG</div>
              <div className="text-amber-300/80">{mvp.lootCollected} Loot</div>
            </div>
          </div>
        )}

        {/* Leaderboard */}
        <div className="rounded-2xl bg-slate-950/90 border border-slate-800 overflow-hidden">
          <div className="grid grid-cols-12 px-3 py-2 text-[10px] font-mono-tech text-slate-400 border-b border-slate-800">
            <span className="col-span-5">PLAYER</span>
            <span className="col-span-2 text-right">K/D</span>
            <span className="col-span-3 text-right">DMG</span>
            <span className="col-span-2 text-right">LOOT</span>
          </div>
          <div className="divide-y divide-slate-800/70">
            {sorted.map((p, idx) => (
              <div
                key={p.id}
                className={`grid grid-cols-12 items-center px-3 py-2.5 text-xs ${
                  p.id === youId ? 'bg-cyan-500/10' : ''
                }`}
              >
                <div className="col-span-5 flex items-center gap-2 min-w-0">
                  <span className="font-mono-tech text-slate-500 w-4 tabular-nums">{idx + 1}</span>
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      backgroundColor:
                        p.team === 'red' ? '#f43f5e' : p.team === 'blue' ? '#38bdf8' : '#fbbf24',
                    }}
                  />
                  <span className="font-semibold text-slate-100 truncate">{p.name}</span>
                </div>
                <div className="col-span-2 text-right font-mono-tech tabular-nums text-slate-200">
                  {p.kills}/{p.deaths}
                </div>
                <div className="col-span-3 text-right font-mono-tech tabular-nums text-cyan-300">
                  {p.damageDealt}
                </div>
                <div className="col-span-2 text-right font-mono-tech tabular-nums text-amber-300">
                  {p.lootCollected}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="mt-auto flex flex-col gap-2.5 pt-2">
          {isHost ? (
            <button
              onClick={onPlayAgain}
              className="w-full min-h-[52px] rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 font-display font-bold text-base tracking-wider flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
            >
              <RotateCcw className="w-4 h-4" />
              PLAY AGAIN
            </button>
          ) : (
            <div className="text-center text-xs font-mono-tech text-slate-400 py-2">
              Waiting for host to rematch...
            </div>
          )}
          <button
            onClick={onLeave}
            className="w-full min-h-[46px] rounded-xl bg-slate-900 border border-slate-700 text-slate-300 font-display font-semibold text-sm tracking-wider"
          >
            EXIT TO TITLE
          </button>
        </div>
      </div>
    </div>
  );
}
