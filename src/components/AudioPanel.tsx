import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SurahEntry } from '../data/types';
import { deleteSurah, listSurahs, type StoredSummary } from '../lib/audio-store';
import { downloadSurah, type DownloadProgress } from '../lib/audio-download';

interface AudioPanelProps {
  surahs: SurahEntry[];
  reciter: string;
  reciterName: string;
}

function megabytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('ar-EG')} ك.ب`;
  return `${(bytes / (1024 * 1024)).toLocaleString('ar-EG', { maximumFractionDigits: 1 })} م.ب`;
}

/**
 * A downloaded surah is a surah that plays with no connection: the text ships in
 * the app, and this keeps the recitation and its timings on the device.
 */
export function AudioPanel({ surahs, reciter, reciterName }: AudioPanelProps) {
  const [rows, setRows] = useState<StoredSummary[]>([]);
  const [busy, setBusy] = useState<number | null>(null);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [note, setNote] = useState('');
  const [query, setQuery] = useState('');

  const refresh = useCallback((): void => {
    listSurahs(reciter)
      .then(setRows)
      .catch(() => setRows([]));
  }, [reciter]);

  useEffect(refresh, [refresh]);

  const saved = useMemo(() => new Map(rows.map((row) => [row.surah, row])), [rows]);
  const total = rows.reduce((sum, row) => sum + row.bytes, 0);

  const shown = useMemo(() => {
    const term = query.trim();
    if (term === '') return surahs;
    return surahs.filter((surah) => surah.name.includes(term) || String(surah.number) === term);
  }, [surahs, query]);

  async function download(surah: number): Promise<void> {
    if (busy !== null) return;
    setBusy(surah);
    setNote('');
    setProgress({ received: 0, total: 0 });
    try {
      await downloadSurah(surah, reciter, (next) => setProgress(next));
      refresh();
      setNote('تم التنزيل. السورة بتشتغل من غير نت.');
    } catch (cause) {
      setNote(cause instanceof Error ? cause.message : 'تعذّر تنزيل السورة.');
    } finally {
      setBusy(null);
      setProgress(null);
    }
  }

  async function remove(surah: number): Promise<void> {
    try {
      await deleteSurah(surah, reciter);
      refresh();
      setNote('اتحذفت من الجهاز.');
    } catch {
      setNote('تعذّر الحذف.');
    }
  }

  const percent = progress !== null && progress.total > 0 ? Math.round((progress.received / progress.total) * 100) : null;

  return (
    <div className="audio">
      <p className="audio__head">
        {rows.length === 0
          ? `مفيش سور محمّلة لقارئ ${reciterName}.`
          : `${rows.length.toLocaleString('ar-EG')} سورة محمّلة · ${megabytes(total)}`}
      </p>
      <input
        className="audio__search"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="دوّر على سورة"
        aria-label="بحث في السور"
      />
      {note !== '' && <p className="audio__note">{note}</p>}
      <ul className="audio__list">
        {shown.map((surah) => {
          const row = saved.get(surah.number);
          const downloading = busy === surah.number;
          return (
            <li key={surah.number} className="audio__row">
              <span className="audio__name">
                {surah.name}
                <span className="audio__count">{surah.ayahCount.toLocaleString('ar-EG')} آية</span>
              </span>
              {downloading ? (
                <span className="audio__state">{percent === null ? 'جارٍ التنزيل…' : `${percent.toLocaleString('ar-EG')}٪`}</span>
              ) : row !== undefined ? (
                <span className="audio__actions">
                  <span className="audio__state audio__state--on">{megabytes(row.bytes)}</span>
                  <button type="button" className="audio__btn audio__btn--ghost" onClick={() => void remove(surah.number)}>
                    حذف
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className="audio__btn"
                  onClick={() => void download(surah.number)}
                  disabled={busy !== null}
                  aria-label={`تنزيل سورة ${surah.name}`}
                >
                  تنزيل
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
