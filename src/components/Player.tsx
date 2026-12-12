import { useRef } from 'react';
import { RECITER, styleLabel } from '../data/quran';
import { arabicNumber, formatClock, progressOf } from '../lib/timings';
import { Icon } from './Icon';

interface PlayerProps {
  playing: boolean;
  timeMs: number;
  durationMs: number;
  activeAyah: number;
  ayahCount: number;
  rate: number;
  repeat: boolean;
  onToggle: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSeek: (ratio: number) => void;
  onRate: (rate: number) => void;
  onRepeat: () => void;
}

const RATES = [0.75, 1, 1.25, 1.5];

export function Player({
  playing,
  timeMs,
  durationMs,
  activeAyah,
  ayahCount,
  rate,
  repeat,
  onToggle,
  onNext,
  onPrevious,
  onSeek,
  onRate,
  onRepeat,
}: PlayerProps) {
  const barRef = useRef<HTMLDivElement | null>(null);
  const ratio = progressOf(timeMs, durationMs);

  function seekFromEvent(clientX: number): void {
    const box = barRef.current?.getBoundingClientRect();
    if (box === undefined) return;
    // RTL: the bar fills from the right, so progress runs right to left.
    const fromRight = box.right - clientX;
    onSeek(Math.min(1, Math.max(0, fromRight / box.width)));
  }

  return (
    <section className="player" aria-label="المشغّل">
      <div className="player__head">
        <span className="player__reciter">{RECITER.name}</span>
        <span className="player__style">{styleLabel(RECITER.style)}</span>
      </div>

      <div className="player__now">
        <span className="player__now-label">الآية</span>
        <span className="player__now-value">{arabicNumber(activeAyah)}</span>
        <span className="player__now-total">من {arabicNumber(ayahCount)}</span>
      </div>

      <div className="player__controls">
        <button type="button" className="round" onClick={onPrevious} aria-label="الآية السابقة">
          <Icon name="prev" size={16} />
        </button>
        <button
          type="button"
          className="round round--main"
          onClick={onToggle}
          aria-label={playing ? 'إيقاف مؤقت' : 'تشغيل التلاوة'}
        >
          <Icon name={playing ? 'pause' : 'play'} size={22} />
        </button>
        <button type="button" className="round" onClick={onNext} aria-label="الآية التالية">
          <Icon name="next" size={16} />
        </button>
        <button
          type="button"
          className={`round round--soft${repeat ? ' is-on' : ''}`}
          onClick={onRepeat}
          aria-pressed={repeat}
          aria-label="تكرار الآية"
        >
          <Icon name="repeat" size={16} />
        </button>
      </div>

      <div
        className="player__bar"
        ref={barRef}
        role="slider"
        tabIndex={0}
        aria-label="موضع التلاوة"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(ratio * 100)}
        aria-valuetext={`${formatClock(timeMs)} من ${formatClock(durationMs)}`}
        onClick={(event) => seekFromEvent(event.clientX)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft') onSeek(Math.min(1, ratio + 0.02));
          if (event.key === 'ArrowRight') onSeek(Math.max(0, ratio - 0.02));
        }}
      >
        <span className="player__fill" style={{ width: `${ratio * 100}%` }} />
      </div>

      <div className="player__foot">
        <span className="player__clock">
          {formatClock(timeMs)} <span className="player__clock-sep">/</span> {formatClock(durationMs)}
        </span>
        <div className="player__rates" role="group" aria-label="سرعة التلاوة">
          {RATES.map((value) => (
            <button
              key={value}
              type="button"
              className={`rate${rate === value ? ' is-on' : ''}`}
              onClick={() => onRate(value)}
              aria-pressed={rate === value}
            >
              {value === 1 ? 'عادي' : `${value}×`}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
