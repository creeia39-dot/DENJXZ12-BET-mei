import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, FastForward, ListVideo, AlertTriangle } from 'lucide-react';
import { CrashMultiplierEntry } from '../utils/crashAnalytics';

interface CrashFlightCanvasProps {
  /** Entrées historiques triées du plus récent au plus ancien */
  entries: CrashMultiplierEntry[];
  /** Entrée sélectionnée pour le replay (ex: clic depuis l'historique) */
  selectedEntry: CrashMultiplierEntry | null;
  onSelectEntry?: (entry: CrashMultiplierEntry) => void;
  /** Cible statistique de référence (ex: 1.50 ou 2.00) affichée en ligne pointillée */
  benchmarkTarget?: number;
}

/**
 * Calcule une durée de vol fluide (en ms) proportionnelle au log du multiplicateur
 * afin que x1.20 reste court et x10.00 soit agréable à regarder.
 */
function getFlightDurationMs(target: number, speed: 1 | 2): number {
  const safe = Math.max(1.01, target);
  const baseMs = 950 + Math.min(4800, Math.log(safe) * 1850);
  return Math.round(baseMs / speed);
}

/**
 * Courbe exponentielle fluide entre 1.00 et target selon t in [0..1].
 */
function multiplierAtProgress(target: number, t: number): number {
  if (t <= 0) return 1.0;
  if (t >= 1) return target;
  // Courbe exponentielle douce : 1 * target^(t^1.18)
  const eased = Math.pow(t, 1.18);
  return Math.pow(target, eased);
}

export const CrashFlightCanvas: React.FC<CrashFlightCanvasProps> = ({
  entries,
  selectedEntry,
  onSelectEntry,
  benchmarkTarget = 2.0,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const pausedProgressRef = useRef<number>(0);

  const [speed, setSpeed] = useState<1 | 2>(1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isCrashed, setIsCrashed] = useState<boolean>(false);
  const [isQueueMode, setIsQueueMode] = useState<boolean>(false);
  const [queueIndex, setQueueIndex] = useState<number>(0);
  const [currentMultiplier, setCurrentMultiplier] = useState<number>(1.0);
  const [progress, setProgress] = useState<number>(0);

  // Détermine le multiplicateur cible actuel pour le replay visuel
  const activeEntry = selectedEntry || entries[0] || null;
  const targetMultiplier = activeEntry ? Math.max(1.0, activeEntry.value) : 1.0;

  // Réinitialise l'animation dès qu'un nouvel élément est sélectionné
  useEffect(() => {
    if (!activeEntry) {
      setIsPlaying(false);
      setIsCrashed(false);
      setProgress(0);
      setCurrentMultiplier(1.0);
      pausedProgressRef.current = 0;
      return;
    }
    setIsCrashed(false);
    setProgress(0);
    setCurrentMultiplier(1.0);
    pausedProgressRef.current = 0;
    startedAtRef.current = performance.now();
    setIsPlaying(true);
  }, [activeEntry?.id]);

  // Boucle d'animation 60fps
  useEffect(() => {
    if (!isPlaying || !activeEntry) return;

    const duration = getFlightDurationMs(targetMultiplier, speed);
    startedAtRef.current = performance.now() - pausedProgressRef.current * duration;

    const tick = (now: number) => {
      const elapsed = now - startedAtRef.current;
      const t = Math.min(1, Math.max(0, elapsed / duration));
      pausedProgressRef.current = t;
      setProgress(t);
      const liveMult = multiplierAtProgress(targetMultiplier, t);
      setCurrentMultiplier(liveMult);

      if (t >= 1) {
        setIsPlaying(false);
        setIsCrashed(true);
        return;
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPlaying, activeEntry?.id, targetMultiplier, speed]);

  // Mode "Rejouer les 5 derniers vols"
  useEffect(() => {
    if (!isQueueMode || !isCrashed) return;
    const queue = entries.slice(0, 5).reverse(); // du plus ancien au plus récent
    if (queueIndex + 1 >= queue.length) {
      setIsQueueMode(false);
      return;
    }
    const timer = window.setTimeout(() => {
      const nextIdx = queueIndex + 1;
      setQueueIndex(nextIdx);
      onSelectEntry?.(queue[nextIdx]);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [isQueueMode, isCrashed, queueIndex, entries, onSelectEntry]);

  // Rendu Canvas haute définition (courbe violet/noir façon Crash + fusée + grille)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(280, Math.round(rect.width));
    const height = Math.max(220, Math.round(rect.height));

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Fond noir / violet profond
    const bgGrad = ctx.createRadialGradient(
      width * 0.75,
      height * 0.2,
      20,
      width * 0.5,
      height * 0.65,
      width * 0.95
    );
    bgGrad.addColorStop(0, isCrashed ? 'rgba(190, 24, 93, 0.24)' : 'rgba(124, 58, 237, 0.28)');
    bgGrad.addColorStop(0.55, '#0B0419');
    bgGrad.addColorStop(1, '#040208');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    const padLeft = 44;
    const padRight = 22;
    const padTop = 26;
    const padBottom = 28;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    // Échelle verticale dynamique
    const yMax = Math.max(2.2, Math.ceil(Math.max(targetMultiplier, currentMultiplier, benchmarkTarget) * 1.18 * 2) / 2);

    const toX = (t: number) => padLeft + t * plotW;
    const toY = (mult: number) => {
      const clamped = Math.max(1, Math.min(yMax, mult));
      const norm = (clamped - 1) / Math.max(0.2, yMax - 1);
      return padTop + plotH - norm * plotH;
    };

    // Grille subtile
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.14)';
    ctx.lineWidth = 1;
    const gridSteps = 4;
    ctx.font = '600 10px Inter, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(196, 181, 253, 0.65)';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    for (let i = 0; i <= gridSteps; i += 1) {
      const val = 1 + ((yMax - 1) * i) / gridSteps;
      const y = toY(val);
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(width - padRight, y);
      ctx.stroke();
      ctx.fillText(`x${val.toFixed(1)}`, padLeft - 6, y);
    }

    // Axes principaux
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.35)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(padLeft, padTop);
    ctx.lineTo(padLeft, height - padBottom);
    ctx.lineTo(width - padRight, height - padBottom);
    ctx.stroke();

    // Ligne pointillée du repère statistique (ex: x2.00)
    if (benchmarkTarget >= 1.1 && benchmarkTarget <= yMax) {
      const benchY = toY(benchmarkTarget);
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(padLeft, benchY);
      ctx.lineTo(width - padRight, benchY);
      ctx.stroke();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.9)';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`Repère stat. x${benchmarkTarget.toFixed(2)}`, width - padRight - 2, benchY - 4);
      ctx.restore();
    }

    // Courbe du vol animé
    if (activeEntry && progress > 0) {
      const steps = 64;
      const maxStep = Math.max(1, Math.round(steps * progress));

      // Remplissage dégradé sous la courbe
      ctx.beginPath();
      ctx.moveTo(toX(0), height - padBottom);
      for (let i = 0; i <= maxStep; i += 1) {
        const t = (i / steps) * 0.95; // laisse un peu d'air à droite
        const m = multiplierAtProgress(targetMultiplier, Math.min(progress, i / steps));
        ctx.lineTo(toX(Math.min(progress * 0.95, t)), toY(m));
      }
      const endX = toX(progress * 0.95);
      const endY = toY(currentMultiplier);
      ctx.lineTo(endX, height - padBottom);
      ctx.closePath();

      const fillGrad = ctx.createLinearGradient(0, padTop, 0, height - padBottom);
      if (isCrashed) {
        fillGrad.addColorStop(0, 'rgba(244, 63, 94, 0.45)');
        fillGrad.addColorStop(1, 'rgba(136, 19, 55, 0.04)');
      } else {
        fillGrad.addColorStop(0, 'rgba(217, 70, 239, 0.5)');
        fillGrad.addColorStop(0.55, 'rgba(124, 58, 237, 0.25)');
        fillGrad.addColorStop(1, 'rgba(124, 58, 237, 0.03)');
      }
      ctx.fillStyle = fillGrad;
      ctx.fill();

      // Trait principal lumineux
      ctx.beginPath();
      for (let i = 0; i <= maxStep; i += 1) {
        const t = i / steps;
        const m = multiplierAtProgress(targetMultiplier, Math.min(progress, t));
        const px = toX(Math.min(progress * 0.95, t * 0.95));
        const py = toY(m);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = isCrashed ? '#FB7185' : '#E879F9';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = isCrashed ? '#F43F5E' : '#C026D3';
      ctx.shadowBlur = 14;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Angle tangent pour orienter le petit avion/fusée
      const prevT = Math.max(0, progress - 0.03);
      const prevM = multiplierAtProgress(targetMultiplier, prevT);
      const angle = Math.atan2(toY(currentMultiplier) - toY(prevM), toX(progress * 0.95) - toX(prevT * 0.95));

      ctx.save();
      ctx.translate(endX, endY);
      ctx.rotate(angle);

      if (isCrashed) {
        // Halo d'explosion stylisé
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(244, 63, 94, 0.35)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#FFE4E6';
        ctx.fill();
      } else {
        // Silhouette d'avion/fusée néon façon Crash
        ctx.shadowColor = '#F0ABFC';
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(-8, -7);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-8, 7);
        ctx.closePath();
        ctx.fill();

        // Aileron violet
        ctx.fillStyle = '#E879F9';
        ctx.beginPath();
        ctx.moveTo(-4, 0);
        ctx.lineTo(-14, -4);
        ctx.lineTo(-11, 0);
        ctx.lineTo(-14, 4);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      ctx.restore();
    }

    ctx.restore();
  }, [activeEntry, progress, currentMultiplier, targetMultiplier, benchmarkTarget, isCrashed]);

  const handleTogglePlay = () => {
    if (!activeEntry) return;
    if (isCrashed || progress >= 1) {
      pausedProgressRef.current = 0;
      setProgress(0);
      setCurrentMultiplier(1.0);
      setIsCrashed(false);
      setIsPlaying(true);
      return;
    }
    setIsPlaying((prev) => !prev);
  };

  const handleReplay = () => {
    if (!activeEntry) return;
    setIsQueueMode(false);
    pausedProgressRef.current = 0;
    setProgress(0);
    setCurrentMultiplier(1.0);
    setIsCrashed(false);
    setIsPlaying(true);
  };

  const handlePlayLast5 = () => {
    if (entries.length === 0) return;
    const queue = entries.slice(0, 5).reverse();
    setIsQueueMode(true);
    setQueueIndex(0);
    onSelectEntry?.(queue[0]);
    pausedProgressRef.current = 0;
    setProgress(0);
    setCurrentMultiplier(1.0);
    setIsCrashed(false);
    setIsPlaying(true);
  };

  return (
    <div className="rounded-3xl bg-[#090414] border border-violet-500/45 overflow-hidden shadow-[0_14px_40px_rgba(88,28,135,0.32)]">
      {/* Barre supérieure du visualiseur */}
      <div className="px-4 py-2.5 bg-black/70 border-b border-violet-500/25 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              !activeEntry
                ? 'bg-zinc-500'
                : isCrashed
                ? 'bg-rose-500'
                : isPlaying
                ? 'bg-fuchsia-400 animate-pulse'
                : 'bg-violet-400'
            }`}
          />
          <span className="text-xs font-bold text-violet-100 truncate">
            {activeEntry
              ? `Replay visuel (historique saisi) · Cible x${targetMultiplier.toFixed(2)}`
              : 'Visualiseur de vol Crash (en attente de données)'}
          </span>
        </div>

        <span className="px-2 py-0.5 rounded-full bg-violet-950/90 border border-violet-400/35 text-[10px] font-bold text-violet-200 uppercase tracking-wide shrink-0">
          {!activeEntry ? 'Vide' : isQueueMode ? `Série ${queueIndex + 1}/5` : isCrashed ? 'CRASH' : 'EN VOL'}
        </span>
      </div>

      {/* Zone vidéo/canvas animée façon 1xBet */}
      <div className="relative h-56 sm:h-64 w-full bg-[#040208]">
        <canvas ref={canvasRef} className="w-full h-full block" />

        {/* Multiplicateur géant au centre */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          {activeEntry ? (
            <>
              <span
                className={`text-4xl sm:text-6xl font-black tabular-nums tracking-tight drop-shadow-[0_4px_20px_rgba(192,38,211,0.55)] transition-colors ${
                  isCrashed ? 'text-rose-400' : 'text-white'
                }`}
              >
                {currentMultiplier.toFixed(2)}x
              </span>
              <span
                className={`mt-1 text-xs sm:text-sm font-extrabold uppercase tracking-wider ${
                  isCrashed ? 'text-rose-300' : 'text-fuchsia-200/90'
                }`}
              >
                {isCrashed ? 'CRASHÉ ! (Fin du replay)' : isPlaying ? 'Vol en cours…' : 'En pause'}
              </span>
              {activeEntry.createdAt && (
                <span className="mt-1 text-[10.5px] text-violet-200/70 tabular-nums">
                  Saisi le {new Date(activeEntry.createdAt).toLocaleString('fr-FR')}
                </span>
              )}
            </>
          ) : (
            <div className="max-w-xs space-y-1.5 bg-black/60 border border-violet-500/30 rounded-2xl px-4 py-3 backdrop-blur-xs">
              <p className="text-sm font-bold text-violet-100">
                Aucun vol à rejouer
              </p>
              <p className="text-[11.5px] text-violet-300/80 leading-snug">
                Ajoutez vos multiplicateurs précédents ci-dessous pour regarder chaque vol animé comme sur 1xBet.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Contrôles de lecture */}
      <div className="px-3.5 py-3 bg-black/80 border-t border-violet-500/25 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!activeEntry}
            onClick={handleTogglePlay}
            className="min-h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-violet-700 to-fuchsia-600 hover:brightness-110 text-white text-xs font-bold flex items-center gap-1.5 transition active:scale-95 disabled:opacity-40"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Pause' : isCrashed ? 'Rejouer' : 'Lire'}</span>
          </button>

          <button
            type="button"
            disabled={!activeEntry}
            onClick={handleReplay}
            aria-label="Relancer le vol"
            className="min-h-[38px] px-2.5 rounded-xl bg-violet-950/80 hover:bg-violet-900 border border-violet-500/35 text-violet-200 text-xs font-semibold flex items-center gap-1 transition active:scale-95 disabled:opacity-40"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}
            className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-bold flex items-center gap-1 transition active:scale-95 ${
              speed === 2
                ? 'bg-fuchsia-600/30 border-fuchsia-400/50 text-fuchsia-200'
                : 'bg-black/70 border-violet-500/30 text-violet-200'
            }`}
          >
            <FastForward className="w-3.5 h-3.5" />
            <span>{speed}x</span>
          </button>
        </div>

        <button
          type="button"
          disabled={entries.length < 2}
          onClick={handlePlayLast5}
          className="min-h-[38px] px-3 rounded-xl bg-violet-950/80 hover:bg-violet-900 border border-violet-500/40 text-violet-100 text-xs font-bold flex items-center gap-1.5 transition active:scale-95 disabled:opacity-40"
        >
          <ListVideo className="w-3.5 h-3.5 text-fuchsia-300" />
          <span>Rejouer les 5 derniers</span>
        </button>
      </div>

      {/* Note transparente sur le flux vidéo officiel */}
      <div className="px-3.5 py-2 bg-violet-950/35 border-t border-violet-500/20 flex items-center gap-2 text-[11px] text-violet-200/80">
        <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
        <span>
          Animation basée uniquement sur vos multiplicateurs enregistrés (le flux vidéo direct 1xBet nécessite une session privée sur{' '}
          <a
            href="https://1xbet.ci"
            target="_blank"
            rel="noopener noreferrer"
            className="text-fuchsia-300 underline font-semibold hover:text-fuchsia-200"
          >
            1xbet.ci
          </a>
          ).
        </span>
      </div>
    </div>
  );
};
