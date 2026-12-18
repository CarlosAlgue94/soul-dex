import React from 'react';
import { BossEntry, SoulsGame } from '../data/bosses';

interface BossCrestProps {
  crestType: BossEntry['crestType'];
  accentHex: string;
  game?: SoulsGame;
  bossId?: string;
  dexNumber?: string;
  bossName?: string;
  composer?: string;
  className?: string;
}

/**
 * Editorial typographic archival folio plate used for secondary catalog entries
 * prior to custom raster oil-painting generation. Replaces basic geometric SVG
 * shapes with clean dark-parchment chiaroscuro, hairline framing, and Cinzel display type.
 */
export const BossCrest: React.FC<BossCrestProps> = ({
  accentHex,
  game = 'Dark Souls',
  dexNumber = '000',
  bossName = '',
  composer = '',
  className = '',
}) => {
  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden bg-[#0E0C0A] p-6 text-center select-none ${className}`}
      style={{
        backgroundImage: `radial-gradient(circle at 50% 42%, ${accentHex}26 0%, #14110F 58%, #090807 100%)`,
      }}
    >
      {/* Subtle archival double-hairline frame */}
      <div
        className="pointer-events-none absolute inset-3 rounded-lg border border-white/[0.06]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-4 rounded border"
        style={{ borderColor: `${accentHex}29` }}
        aria-hidden="true"
      />

      {/* Watermark folio index */}
      <div
        className="pointer-events-none font-display text-6xl font-bold tracking-widest opacity-[0.08]"
        style={{ color: accentHex }}
        aria-hidden="true"
      >
        {dexNumber}
      </div>

      <div className="relative z-10 -mt-5 flex max-w-[85%] flex-col items-center gap-1.5">
        <span
          className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em]"
          style={{ color: accentHex }}
        >
          Folio #{dexNumber}
        </span>

        {bossName && (
          <span className="font-display text-base font-semibold leading-snug text-[#EDE7DC] line-clamp-2">
            {bossName}
          </span>
        )}

        <span className="text-[11px] tracking-wide text-[#9D9488]">
          {game}
          {composer ? ` · ${composer}` : ''}
        </span>
      </div>
    </div>
  );
};
