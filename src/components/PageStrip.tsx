import { arabicNumber } from '../lib/timings';

interface PageStripProps {
  page: number;
  pageCount: number;
  playing: boolean;
  onPage: (page: number) => void;
  onToggle: () => void;
}

/**
 * The reader's place in the mushaf: a dotted track with the current page as a
 * marker, and the play button at its start. Dragging the marker or tapping the
 * track goes to that page.
 */
export function PageStrip({ page, pageCount, playing, onPage, onToggle }: PageStripProps) {
  const ratio = (page - 1) / Math.max(1, pageCount - 1);
  return (
    <div className="strip" aria-label="تقليب الصفحات">
      <button
        type="button"
        className="strip__play"
        onClick={onToggle}
        aria-label={playing ? 'إيقاف التلاوة' : 'تشغيل التلاوة'}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          {playing ? (
            <path d="M7.5 5h3.2v14H7.5zM13.3 5h3.2v14h-3.2z" fill="currentColor" />
          ) : (
            <path d="M8 5.2v13.6L19 12z" fill="currentColor" />
          )}
        </svg>
      </button>
      <div className="strip__track" dir="rtl">
        <span className="strip__dots" aria-hidden="true" />
        <span className="strip__chip" style={{ insetInlineStart: `calc(${ratio * 100}% - ${ratio * 52}px)` }}>
          {arabicNumber(page)}
        </span>
        <input
          className="strip__range"
          type="range"
          min={1}
          max={pageCount}
          value={page}
          onChange={(event) => onPage(Number(event.target.value))}
          aria-label="رقم الصفحة"
          aria-valuetext={`صفحة ${arabicNumber(page)} من ${arabicNumber(pageCount)}`}
        />
      </div>
    </div>
  );
}
