import { useEffect, useState } from 'react';
import { fetchLayout, LINES_PER_PAGE, type LayoutLine } from '../lib/layout';

interface PageLinesProps {
  page: number;
  onPick: (verseKey: string) => void;
  /** the printed surah band, drawn in the empty lines the print leaves at the top */
  head?: React.ReactNode;
}

/**
 * A page drawn as the print draws it: fifteen fixed lines, each word in its place.
 * The line boxes are equal so the page fills its box exactly, whatever the page holds.
 */
export function PageLines({ page, onPick, head }: PageLinesProps) {
  const [lines, setLines] = useState<LayoutLine[] | null>(null);

  useEffect(() => {
    let alive = true;
    setLines(null);
    fetchLayout(page)
      .then((next) => {
        if (alive) setLines(next);
      })
      .catch(() => {
        if (alive) setLines([]);
      });
    return () => {
      alive = false;
    };
  }, [page]);

  if (lines === null) return <p className="page__loading">جارٍ تحضير الصفحة…</p>;

  const firstLine = lines[0]?.line ?? 1;
  const headRows = firstLine > 1 ? firstLine - 1 : 0;

  return (
    <div className="plines" aria-label="نص الصفحة">
      {head !== undefined && headRows > 0 && (
        <div className="pline pline--head" style={{ gridRow: `1 / span ${headRows}` }}>
          {head}
        </div>
      )}
      {lines.map((line) => (
        <p className="pline" key={line.line} style={{ gridRow: line.line }}>
          {line.words.map((word, index) =>
            word.k === 'end' ? (
              <span className="pline__marker" key={`${line.line}-${index}`}>
                {word.t}
              </span>
            ) : (
              <span
                className="pline__word"
                key={`${line.line}-${index}`}
                onClick={() => onPick(word.s)}
                role="button"
                tabIndex={-1}
              >
                {word.t}
              </span>
            ),
          )}
        </p>
      ))}
      {lines.length === 0 && <p className="page__loading">تعذّر تحميل الصفحة.</p>}
      <span className="plines__grid" aria-hidden="true" data-lines={LINES_PER_PAGE} />
    </div>
  );
}
