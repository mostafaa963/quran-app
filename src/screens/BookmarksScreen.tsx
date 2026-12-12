import { arabicNumber } from '../lib/timings';
import { since, type Bookmark } from '../lib/store';

interface BookmarksScreenProps {
  items: Bookmark[];
  onOpen: (page: number) => void;
  onRemove: (page: number) => void;
}

export function BookmarksScreen({ items, onOpen, onRemove }: BookmarksScreenProps) {
  return (
    <section className="panel" aria-label="المرجعيات">
      <p className="group">المرجعيات</p>
      {items.length === 0 ? (
        <p className="empty">لسه مفيش مرجعيات. اضغط أيقونة العلامة فوق الصفحة وهتتحفظ هنا.</p>
      ) : (
        <ul className="rows">
          {items.map((item) => (
            <li key={item.page} className="row row--split">
              <button type="button" className="row__main" onClick={() => onOpen(item.page)}>
                <span className="row__name">سورة {item.surah}</span>
                <span className="row__meta">
                  الجزء {arabicNumber(item.juz)} · {since(item.at)}
                </span>
                <span className="row__page">{arabicNumber(item.page)}</span>
              </button>
              <button
                type="button"
                className="row__remove"
                onClick={() => onRemove(item.page)}
                aria-label={`حذف مرجعية صفحة ${arabicNumber(item.page)}`}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
