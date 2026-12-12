import { TAFSIR_EDITIONS } from '../data/quran';
import type { LoadStatus } from '../state/useReader';
import { arabicNumber } from '../lib/timings';

interface TafsirCardProps {
  ayah: number;
  text: string | null;
  sourceName: string | null;
  status: LoadStatus;
  editionId: string;
  onEdition: (editionId: string) => void;
  onPlayAyah?: () => void;
  onWords?: () => void;
}

export function TafsirCard({
  ayah,
  text,
  sourceName,
  status,
  editionId,
  onEdition,
  onPlayAyah,
  onWords,
}: TafsirCardProps) {
  return (
    <section className="tafsir" aria-label="التفسير">
      <header className="tafsir__head">
        <div>
          <p className="tafsir__kicker">تفسير الآية {arabicNumber(ayah)}</p>
          {sourceName !== null && <p className="tafsir__source">{sourceName}</p>}
        </div>
        <label className="tafsir__pick">
          <span className="visually-hidden">اختيار التفسير</span>
          <select value={editionId} onChange={(event) => onEdition(event.target.value)}>
            {TAFSIR_EDITIONS.map((edition) => (
              <option key={edition.id} value={edition.id}>
                {edition.label}
              </option>
            ))}
          </select>
        </label>
      </header>

      {onPlayAyah !== undefined && onWords !== undefined && (
        <div className="tafsir__actions">
          <button type="button" className="tool tool--label" onClick={onPlayAyah}>
            <span className="tool__glyph" aria-hidden="true">▶</span> استمع للآية
          </button>
          <button type="button" className="tool tool--label" onClick={onWords}>
            معاني الكلمات
          </button>
        </div>
      )}

      {status === 'loading' && <p className="tafsir__note">جارٍ تحميل التفسير…</p>}
      {status === 'error' && <p className="tafsir__note tafsir__note--bad">تعذّر تحميل التفسير. جرّب إعادة التحميل.</p>}
      {status === 'ready' && text !== null && <p className="tafsir__text">{text}</p>}

      <footer className="tafsir__foot">
        النص كما هو منشور في {sourceName ?? 'المصدر'} — بدون تصرف.
      </footer>
    </section>
  );
}
