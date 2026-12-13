import { useState } from 'react';
import { arabicNumber } from '../lib/timings';

interface PageStripProps {
  page: number;
  pageCount: number;
  playing: boolean;
  onPage: (page: number) => void;
  onToggle: () => void;
}

/**
 * The reader's place in the mushaf: a dotted track and the page number. It only
 * shows where you are; the page changes by swiping the text or by typing a number
 * here, so a stray tap on the strip can never throw you to another page.
 */
export function PageStrip({ page, pageCount, playing, onPage, onToggle }: PageStripProps) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const ratio = (page - 1) / Math.max(1, pageCount - 1);

  function jump(event: React.FormEvent): void {
    event.preventDefault();
    const target = Number(value);
    if (Number.isFinite(target) && target >= 1 && target <= pageCount) {
      onPage(Math.round(target));
      setOpen(false);
      setValue('');
    }
  }

  return (
    <div className="strip" aria-label="تقليب الصفحات">
      <div className="strip__track" dir="rtl">
        <span className="strip__dots" aria-hidden="true" />
        <button
          type="button"
          className="strip__chip"
          style={{ insetInlineStart: `calc(${ratio * 100}% - ${ratio * 52}px)` }}
          onClick={() => setOpen((was) => !was)}
          aria-expanded={open}
          aria-label={`صفحة ${arabicNumber(page)} — اكتب رقم صفحة للانتقال`}
        >
          {arabicNumber(page)}
        </button>
      </div>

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

      {open && (
        <form className="strip__jump" onSubmit={jump}>
          <input
            className="strip__jump-field"
            type="number"
            inputMode="numeric"
            min={1}
            max={pageCount}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder={`١ - ${arabicNumber(pageCount)}`}
            aria-label="رقم الصفحة"
            autoFocus
          />
          <button type="submit" className="strip__jump-go">
            اذهب
          </button>
        </form>
      )}
    </div>
  );
}
