import { arabicNumber } from '../lib/timings';

interface SurahBandProps {
  name: string;
  revelation: 'makki' | 'madani';
  ayahCount: number;
}

/** a small corner flourish, drawn for the band rather than copied from a page */
function Corner({ flipX = false, flipY = false }: { flipX?: boolean; flipY?: boolean }) {
  return (
    <svg
      className="surah-band__corner"
      viewBox="0 0 20 20"
      aria-hidden="true"
      style={{ transform: `scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1})` }}
    >
      <path d="M2 18C2 9 9 2 18 2" fill="none" stroke="currentColor" strokeWidth="1" />
      <path d="M5 18C5 11 11 5 18 5" fill="none" stroke="currentColor" strokeWidth="0.6" opacity="0.7" />
      <path d="M2 11.5l2.2-2.2 2.2 2.2-2.2 2.2z" fill="currentColor" opacity="0.75" />
    </svg>
  );
}

/**
 * The band that opens a surah: a double frame with a cartouche for the name and
 * a cell at each end, in our own beige and gold rather than a copy of a printed page.
 */
export function SurahBand({ name, revelation, ayahCount }: SurahBandProps) {
  return (
    <div className="surah-band">
      <Corner />
      <Corner flipX />
      <Corner flipY />
      <Corner flipX flipY />

      <span className="surah-band__cell surah-band__cell--kind">
        {revelation === 'makki' ? 'مكية' : 'مدنية'}
      </span>

      <span className="surah-band__plate">
        <svg className="surah-band__plate-shape" viewBox="0 0 200 34" preserveAspectRatio="none" aria-hidden="true">
          <path d="M14 1h172l13 16-13 16H14L1 17z" fill="none" stroke="currentColor" strokeWidth="1" />
          <path d="M17 4h166l10 13-10 13H17L7 17z" fill="none" stroke="currentColor" strokeWidth="0.5" opacity="0.55" />
        </svg>
        <span className="surah-band__name">سورة {name}</span>
      </span>

      <span className="surah-band__cell surah-band__cell--count">
        <span className="surah-band__num">{arabicNumber(ayahCount)}</span>
        <span>آية</span>
      </span>
    </div>
  );
}
