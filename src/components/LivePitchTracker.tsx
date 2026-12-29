import React, { useEffect, useRef, useState } from 'react';
import { PitchMatchEvent, TrackerPlayerStat } from '../types';

interface LivePitchTrackerProps {
  team1: string;
  team2: string;
  ballX: number; // 0..100
  ballY: number; // 0..100
  activeTeam: 'HOME' | 'AWAY' | 'NEUTRAL';
  zoneLabel?: string;
  activeEvent?: PitchMatchEvent | null;
  players?: TrackerPlayerStat[];
  ballTrajectory?: Array<{ x: number; y: number }>;
  status: 'LIVE' | 'UPCOMING' | 'FINISHED';
}

// Coordonnées tactiques 4-3-3 par défaut (formationPlace 1..11)
const FORMATION_SLOTS: Record<number, [number, number]> = {
  1: [7, 50],
  2: [22, 16],
  3: [20, 38],
  4: [20, 62],
  5: [22, 84],
  6: [38, 30],
  7: [36, 50],
  8: [38, 70],
  9: [56, 20],
  10: [58, 50],
  11: [56, 80],
};

interface PlayerHitbox {
  id: string;
  name: string;
  jersey: string;
  position: string;
  teamName: string;
  cx: number;
  cy: number;
}

export const LivePitchTracker: React.FC<LivePitchTrackerProps> = ({
  team1,
  team2,
  ballX,
  ballY,
  activeTeam,
  zoneLabel,
  activeEvent,
  players = [],
  ballTrajectory = [],
  status,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animBallRef = useRef<{ x: number; y: number }>({ x: ballX, y: ballY });
  const targetRef = useRef<{ x: number; y: number }>({ x: ballX, y: ballY });
  const pulsePhaseRef = useRef<number>(0);
  const hitboxesRef = useRef<PlayerHitbox[]>([]);
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerHitbox | null>(null);

  useEffect(() => {
    targetRef.current = {
      x: Math.max(3, Math.min(97, ballX)),
      y: Math.max(5, Math.min(95, ballY)),
    };
  }, [ballX, ballY]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const render = () => {
      const dpr = window.devicePixelRatio || 1;
      const cssW = canvas.clientWidth || 640;
      const cssH = canvas.clientHeight || 235;

      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const w = cssW;
      const h = cssH;
      const pad = 12;
      const pw = w - pad * 2;
      const ph = h - pad * 2;

      // 1. Pelouse 2D avec bandes tondues
      ctx.fillStyle = '#144918';
      ctx.fillRect(0, 0, w, h);

      const stripeCount = 10;
      const stripeW = pw / stripeCount;
      for (let i = 0; i < stripeCount; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#1B5E20' : '#206C26';
        ctx.fillRect(pad + i * stripeW, pad, stripeW + 0.5, ph);
      }

      // 2. Lignes blanches du terrain
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(pad, pad, pw, ph);

      ctx.beginPath();
      ctx.moveTo(pad + pw / 2, pad);
      ctx.lineTo(pad + pw / 2, pad + ph);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(pad + pw / 2, pad + ph / 2, Math.min(pw, ph) * 0.17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(pad + pw / 2, pad + ph / 2, 2.5, 0, Math.PI * 2);
      ctx.fill();

      const boxW = pw * 0.145;
      const boxH = ph * 0.54;
      const smallW = pw * 0.055;
      const smallH = ph * 0.26;
      ctx.strokeRect(pad, pad + (ph - boxH) / 2, boxW, boxH);
      ctx.strokeRect(pad + pw - boxW, pad + (ph - boxH) / 2, boxW, boxH);
      ctx.strokeRect(pad, pad + (ph - smallH) / 2, smallW, smallH);
      ctx.strokeRect(pad + pw - smallW, pad + (ph - smallH) / 2, smallW, smallH);

      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(pad - 4, pad + ph * 0.4, 4, ph * 0.2);
      ctx.fillRect(pad + pw, pad + ph * 0.4, 4, ph * 0.2);

      // 3. Trajectoire des actions récentes réelles ESPN
      if (ballTrajectory.length >= 2) {
        ctx.beginPath();
        ballTrajectory.forEach((pt, idx) => {
          const px = pad + (pt.x / 100) * pw;
          const py = pad + (pt.y / 100) * ph;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 4. Interpolation douce du ballon vers les coordonnées ESPN de l'action en cours
      pulsePhaseRef.current += 0.05;
      const liveDriftX =
        status === 'LIVE' ? Math.sin(pulsePhaseRef.current * 0.85) * 1.1 : 0;
      const liveDriftY =
        status === 'LIVE' ? Math.cos(pulsePhaseRef.current * 1.05) * 1.4 : 0;

      const tx = Math.max(3, Math.min(97, targetRef.current.x + liveDriftX));
      const ty = Math.max(6, Math.min(94, targetRef.current.y + liveDriftY));

      animBallRef.current.x += (tx - animBallRef.current.x) * 0.14;
      animBallRef.current.y += (ty - animBallRef.current.y) * 0.14;

      const bx = pad + (animBallRef.current.x / 100) * pw;
      const by = pad + (animBallRef.current.y / 100) * ph;

      // 5. Joueurs 2D sur le terrain (compositions officielles ESPN si disponibles, sinon 11v11)
      const homeStarters = players.filter((p) => p.team === 'HOME' && p.starter).slice(0, 11);
      const awayStarters = players.filter((p) => p.team === 'AWAY' && p.starter).slice(0, 11);
      const shiftBias = ((animBallRef.current.x - 50) / 50) * 8;
      const nextHitboxes: PlayerHitbox[] = [];

      const drawPlayerDot = (
        id: string,
        name: string,
        position: string,
        teamName: string,
        pxPct: number,
        pyPct: number,
        color: string,
        jersey: string,
        highlight = false
      ) => {
        const px = pad + (Math.max(4, Math.min(96, pxPct)) / 100) * pw;
        const py = pad + (Math.max(7, Math.min(93, pyPct)) / 100) * ph;

        if (highlight) {
          ctx.beginPath();
          ctx.arc(px, py, 11, 0, Math.PI * 2);
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(px, py, highlight ? 8.2 : 6.5, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = highlight ? 1.8 : 1.25;
        ctx.strokeStyle = '#0F172A';
        ctx.stroke();

        ctx.fillStyle = '#0F172A';
        ctx.font = 'bold 7.5px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(jersey, px, py + 0.4);

        if (name) {
          const shortName = name.split(' ').pop() || name;
          ctx.font = '600 7.5px sans-serif';
          ctx.fillStyle = 'rgba(255,255,255,0.88)';
          ctx.fillText(shortName.slice(0, 10), px, py + 12);
        }

        nextHitboxes.push({ id, name, jersey, position, teamName, cx: px, cy: py });
      };

      for (let i = 1; i <= 11; i++) {
        const slot = FORMATION_SLOTS[i];
        const p = homeStarters[i - 1];
        const baseX = i === 1 ? slot[0] : slot[0] + shiftBias * 0.85;
        const isHighlighted =
          Boolean(activeEvent?.playerName) &&
          Boolean(p?.name) &&
          activeEvent!.playerName.toLowerCase().includes(p!.name.split(' ').pop()?.toLowerCase() || '___');
        drawPlayerDot(
          p?.id || `h-${i}`,
          p?.name || '',
          p?.position || '-',
          team1,
          baseX,
          slot[1],
          '#FACC15',
          p?.jersey && p.jersey !== '-' ? p.jersey : String(i),
          isHighlighted
        );
      }

      for (let i = 1; i <= 11; i++) {
        const slot = FORMATION_SLOTS[i];
        const p = awayStarters[i - 1];
        const mirroredX = 100 - slot[0];
        const baseX = i === 1 ? mirroredX : mirroredX + shiftBias * 0.85;
        const isHighlighted =
          Boolean(activeEvent?.playerName) &&
          Boolean(p?.name) &&
          activeEvent!.playerName.toLowerCase().includes(p!.name.split(' ').pop()?.toLowerCase() || '___');
        drawPlayerDot(
          p?.id || `a-${i}`,
          p?.name || '',
          p?.position || '-',
          team2,
          baseX,
          slot[1],
          '#22D3EE',
          p?.jersey && p.jersey !== '-' ? p.jersey : String(i),
          isHighlighted
        );
      }

      hitboxesRef.current = nextHitboxes;

      // 6. Onde d'action autour du ballon
      const pulse = (Math.sin(pulsePhaseRef.current * 2) + 1) * 0.5;
      const ringRadius = 11 + pulse * 10;
      const ringColor =
        activeEvent?.eventType === 'GOAL'
          ? `rgba(16, 185, 129, ${0.75 - pulse * 0.55})`
          : activeTeam === 'HOME'
          ? `rgba(250, 204, 21, ${0.7 - pulse * 0.5})`
          : activeTeam === 'AWAY'
          ? `rgba(34, 211, 238, ${0.7 - pulse * 0.5})`
          : `rgba(255, 255, 255, ${0.5 - pulse * 0.35})`;

      ctx.beginPath();
      ctx.arc(bx, by, ringRadius, 0, Math.PI * 2);
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = activeEvent?.eventType === 'GOAL' ? 3 : 2;
      ctx.stroke();

      // 7. Ballon animé avec ombre
      ctx.beginPath();
      ctx.ellipse(bx + 1.5, by + 4.5, 5, 2.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#0F172A';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(bx, by, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = '#0F172A';
      ctx.fill();

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [activeTeam, activeEvent, ballTrajectory, players, status, team1, team2]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    let closest: PlayerHitbox | null = null;
    let bestDist = 18;
    for (const box of hitboxesRef.current) {
      if (!box.name) continue;
      const d = Math.hypot(box.cx - clickX, box.cy - clickY);
      if (d <= bestDist) {
        bestDist = d;
        closest = box;
      }
    }
    setSelectedPlayer(closest);
  };

  return (
    <div className="rounded-2xl overflow-hidden border border-emerald-500/40 bg-[#144918] shadow-inner">
      <div className="px-3 py-1.5 bg-slate-950/75 border-b border-white/10 flex items-center justify-between gap-2 text-[11px] text-white">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-bold text-yellow-300 truncate">{team1}</span>
          <span className="text-slate-500">vs</span>
          <span className="font-bold text-cyan-300 truncate">{team2}</span>
        </div>
        <span className="font-semibold text-emerald-300 truncate shrink-0">
          {zoneLabel || (status === 'LIVE' ? 'Action en direct' : 'Terrain 2D')}
        </span>
      </div>

      <canvas
        ref={canvasRef}
        onClick={handleCanvasClick}
        aria-label={`Terrain 2D animé ${team1} contre ${team2}`}
        className="w-full h-[215px] sm:h-[245px] block cursor-pointer"
      />

      {selectedPlayer && (
        <div className="px-3 py-1.5 bg-slate-900/95 border-t border-white/10 flex items-center justify-between gap-2 text-[11px] text-slate-200">
          <span className="truncate">
            <strong className="font-mono text-white">#{selectedPlayer.jersey}</strong>{' '}
            <strong className="text-white">{selectedPlayer.name}</strong> · {selectedPlayer.teamName} ({selectedPlayer.position})
          </span>
          <button
            type="button"
            onClick={() => setSelectedPlayer(null)}
            className="text-slate-400 hover:text-white font-semibold shrink-0"
          >
            Fermer
          </button>
        </div>
      )}

      {activeEvent && (
        <div className="px-3 py-1.5 bg-slate-950/85 border-t border-white/10 flex items-center justify-between gap-2 text-[11px]">
          <span className="font-bold text-white shrink-0">
            {activeEvent.clockLabel} · {activeEvent.playerName}
          </span>
          <span className="text-slate-300 truncate">{activeEvent.detail}</span>
        </div>
      )}
    </div>
  );
};
