import React from 'react';

interface SnowflakeSpec {
  id: number;
  leftClass: string;
  sizeClass: string;
  altDirection: boolean;
  toneClass: string;
  durationSec: number;
  delaySec: number;
  desktopOnly?: boolean;
}

// Nombre optimisé (10 mobile / 14 desktop) en transform/opacity GPU uniquement pour garder 60fps sur Android
const SNOWFLAKES: SnowflakeSpec[] = [
  { id: 1, leftClass: 'left-[5%]', sizeClass: 'w-1.5 h-1.5', altDirection: false, toneClass: 'bg-white/85 dark:bg-white/75', durationSec: 13, delaySec: -2 },
  { id: 2, leftClass: 'left-[11%]', sizeClass: 'w-2 h-2', altDirection: true, toneClass: 'bg-amber-200/75 dark:bg-amber-200/60', durationSec: 16, delaySec: -7, desktopOnly: true },
  { id: 3, leftClass: 'left-[18%]', sizeClass: 'w-1 h-1', altDirection: false, toneClass: 'bg-sky-200/80 dark:bg-white/65', durationSec: 12.5, delaySec: -4 },
  { id: 4, leftClass: 'left-[26%]', sizeClass: 'w-2 h-2', altDirection: true, toneClass: 'bg-white/85 dark:bg-white/70', durationSec: 18, delaySec: -11 },
  { id: 5, leftClass: 'left-[34%]', sizeClass: 'w-1.5 h-1.5', altDirection: false, toneClass: 'bg-white/75 dark:bg-emerald-100/65', durationSec: 14, delaySec: -1, desktopOnly: true },
  { id: 6, leftClass: 'left-[42%]', sizeClass: 'w-1.5 h-1.5', altDirection: true, toneClass: 'bg-amber-200/70 dark:bg-amber-100/60', durationSec: 15, delaySec: -9 },
  { id: 7, leftClass: 'left-[50%]', sizeClass: 'w-2 h-2', altDirection: false, toneClass: 'bg-white/85 dark:bg-white/75', durationSec: 19, delaySec: -5 },
  { id: 8, leftClass: 'left-[58%]', sizeClass: 'w-1.5 h-1.5', altDirection: true, toneClass: 'bg-sky-100/80 dark:bg-white/60', durationSec: 13.5, delaySec: -10, desktopOnly: true },
  { id: 9, leftClass: 'left-[66%]', sizeClass: 'w-1 h-1', altDirection: false, toneClass: 'bg-white/80 dark:bg-white/70', durationSec: 11.5, delaySec: -3 },
  { id: 10, leftClass: 'left-[74%]', sizeClass: 'w-2 h-2', altDirection: true, toneClass: 'bg-amber-200/75 dark:bg-amber-200/65', durationSec: 17.5, delaySec: -14 },
  { id: 11, leftClass: 'left-[82%]', sizeClass: 'w-1.5 h-1.5', altDirection: false, toneClass: 'bg-white/85 dark:bg-white/75', durationSec: 14.5, delaySec: -6 },
  { id: 12, leftClass: 'left-[89%]', sizeClass: 'w-1 h-1', altDirection: true, toneClass: 'bg-sky-200/75 dark:bg-white/60', durationSec: 12.5, delaySec: -8, desktopOnly: true },
  { id: 13, leftClass: 'left-[94%]', sizeClass: 'w-2 h-2', altDirection: false, toneClass: 'bg-white/80 dark:bg-white/70', durationSec: 18.5, delaySec: -12 },
  { id: 14, leftClass: 'left-[47%]', sizeClass: 'w-1.5 h-1.5', altDirection: true, toneClass: 'bg-white/70 dark:bg-white/60', durationSec: 21, delaySec: -16 },
];

export const ChristmasAtmosphere: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-[1] select-none"
    >
      {/* Halo ambiant nuit d'hiver, bleu lumineux & or discret */}
      <div className="absolute -top-32 -left-24 w-[380px] h-[380px] rounded-full bg-sky-500/[0.07] dark:bg-sky-500/[0.1] blur-3xl" />
      <div className="absolute -top-24 -right-24 w-[380px] h-[380px] rounded-full bg-blue-600/[0.07] dark:bg-blue-600/[0.1] blur-3xl" />
      <div className="hidden sm:block absolute bottom-10 left-1/2 -translate-x-1/2 w-[500px] h-[260px] rounded-full bg-amber-400/[0.05] dark:bg-amber-400/[0.06] blur-3xl" />

      {/* Étoiles dorées scintillantes */}
      <svg
        className="xmas-star-twinkle absolute top-20 left-[8%] w-3.5 h-3.5 text-amber-400/50 dark:text-amber-300/45"
        style={{ '--twinkle-delay': '0s' } as React.CSSProperties}
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <path d="M12 2L14.3 9.2L21.5 11.5L14.3 13.8L12 21L9.7 13.8L2.5 11.5L9.7 9.2L12 2Z" />
      </svg>
      <svg
        className="xmas-star-twinkle absolute top-28 right-[10%] w-4 h-4 text-amber-400/55 dark:text-amber-300/50"
        style={{ '--twinkle-delay': '1.2s' } as React.CSSProperties}
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <path d="M12 2L14.3 9.2L21.5 11.5L14.3 13.8L12 21L9.7 13.8L2.5 11.5L9.7 9.2L12 2Z" />
      </svg>
      <svg
        className="xmas-star-twinkle hidden sm:block absolute top-[45%] left-[4%] w-3 h-3 text-sky-400/45 dark:text-sky-300/45"
        style={{ '--twinkle-delay': '2.1s' } as React.CSSProperties}
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <path d="M12 2L14.3 9.2L21.5 11.5L14.3 13.8L12 21L9.7 13.8L2.5 11.5L9.7 9.2L12 2Z" />
      </svg>
      <svg
        className="xmas-star-twinkle hidden sm:block absolute top-[58%] right-[5%] w-3.5 h-3.5 text-blue-400/40 dark:text-amber-300/40"
        style={{ '--twinkle-delay': '0.7s' } as React.CSSProperties}
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <path d="M12 2L14.3 9.2L21.5 11.5L14.3 13.8L12 21L9.7 13.8L2.5 11.5L9.7 9.2L12 2Z" />
      </svg>

      {/* Chute de neige légère (GPU transform/opacity) */}
      {SNOWFLAKES.map((flake) => (
        <span
          key={flake.id}
          className={`${flake.desktopOnly ? 'hidden sm:block ' : ''}absolute -top-4 rounded-full shadow-[0_0_5px_rgba(255,255,255,0.45)] ${flake.leftClass} ${flake.sizeClass} ${flake.toneClass} ${
            flake.altDirection ? 'xmas-snow-flake-alt' : 'xmas-snow-flake'
          }`}
          style={
            {
              '--snow-dur': `${flake.durationSec}s`,
              '--snow-delay': `${flake.delaySec}s`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};

export const ChristmasFairyLightsStrip: React.FC<{ className?: string }> = ({ className = '' }) => {
  const bulbs = [
    { color: 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.85)]', delay: '0s' },
    { color: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.85)]', delay: '0.4s' },
    { color: 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]', delay: '0.8s' },
    { color: 'bg-blue-400 shadow-[0_0_8px_rgba(96,165,250,0.85)]', delay: '1.2s' },
    { color: 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.85)]', delay: '1.6s' },
    { color: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.85)]', delay: '0.3s' },
    { color: 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]', delay: '0.9s' },
    { color: 'bg-blue-400 shadow-[0_0_8px_rgba(96,165,250,0.85)]', delay: '1.5s' },
    { color: 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.85)]', delay: '0.5s' },
    { color: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.85)]', delay: '1.1s' },
    { color: 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]', delay: '1.7s' },
    { color: 'bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.85)]', delay: '0.2s' },
  ];

  return (
    <div
      aria-hidden="true"
      className={`relative w-full flex items-center justify-between px-4 sm:px-8 pointer-events-none select-none ${className}`}
    >
      {/* Fil festonné discret de guirlande */}
      <svg
        className="absolute inset-x-3 -top-0.5 w-[calc(100%-1.5rem)] h-2.5 text-amber-400/25 overflow-visible"
        viewBox="0 0 400 10"
        preserveAspectRatio="none"
        fill="none"
      >
        <path
          d="M0 2 Q 25 9, 50 2 T 100 2 T 150 2 T 200 2 T 250 2 T 300 2 T 350 2 T 400 2"
          stroke="currentColor"
          strokeWidth="1"
        />
      </svg>
      {bulbs.map((bulb, idx) => (
        <span
          key={idx}
          className={`relative z-10 xmas-garland-bulb w-1.5 h-1.5 rounded-full ${bulb.color}`}
          style={{ '--bulb-delay': bulb.delay } as React.CSSProperties}
        />
      ))}
    </div>
  );
};
