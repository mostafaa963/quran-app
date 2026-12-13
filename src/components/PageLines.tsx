import { useEffect, useState } from 'react';
import { fetchLayout, LINES_PER_PAGE, type LayoutLine } from '../lib/layout';

export interface SurahHeading {
  name: string;
  revelation: 'makki' | 'madani';
  ayahCount: number;
}

interface PageLinesProps {
  page: number;
  onPick: (verseKey: string) => void;
  /** a surah's printed band, for the empty lines the print leaves above its first ayah */
  band: (surahNumber: number) => SurahHeading | null;
}

/**
 * A page drawn as the print draws it: fifteen fixed lines, each word in its place.
 * The line boxes are equal so the page fills its box exactly, whatever the page holds.
 */
export function PageLines({ page, onPick, band }: PageLinesProps) {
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

  // a page can hold the end of one surah and the start of the next: the print leaves
  // empty lines above a new surah for its band, and those rows are where it goes
  const byLine = new Map(lines.map((line) => [line.line, line]));
  const starts = new Map<number, number>();
  for (const line of lines) {
    const first = line.words[0];
    if (first !== undefined && first.s.endsWith(':1')) starts.set(line.line, Number(first.s.split(':')[0]));
  }
  const rows: { row: number; line?: LayoutLine; surah?: number }[] = [];
  for (let row = 1; row <= LINES_PER_PAGE; row += 1) {
    const line = byLine.get(row);
    if (line !== undefined) {
      rows.push({ row, line });
      continue;
    }
    const nextStart = [...starts.keys()].filter((at) => at > row).sort((a, b) => a - b)[0];
    // one band per gap: the first empty line of a run of empty lines carries it
    const firstOfRun = row === 1 || byLine.has(row - 1);
    rows.push({ row, surah: nextStart === undefined || !firstOfRun ? undefined : starts.get(nextStart) });
  }

  return (
    <div className="plines" aria-label="نص الصفحة">
      {rows.map((slot) => {
        if (slot.line !== undefined) {
          return (
            <p className="pline" key={slot.row} style={{ gridRow: slot.row }}>
              {slot.line.words.map((word, index) =>
                word.k === 'end' ? (
                  <span className="pline__marker" key={`${slot.row}-${index}`}>
                    {word.t}
                  </span>
                ) : (
                  <span
                    className="pline__word"
                    key={`${slot.row}-${index}`}
                    onClick={() => onPick(word.s)}
                    role="button"
                    tabIndex={-1}
                  >
                    {word.t}
                  </span>
                ),
              )}
            </p>
          );
        }
        const heading = slot.surah === undefined ? null : band(slot.surah);
        if (heading === null) {
          return <p className="pline pline--blank" key={slot.row} style={{ gridRow: slot.row }} />;
        }
        return (
          <p className="pline pline--head" key={slot.row} style={{ gridRow: slot.row }}>
            <span className="pline__band">
              <span className="pline__band-side">{heading.revelation === 'makki' ? 'مكية' : 'مدنية'}</span>
              <span className="pline__band-name">سورة {heading.name}</span>
              <span className="pline__band-side">{heading.ayahCount.toLocaleString('ar-EG')} آية</span>
            </span>
          </p>
        );
      })}
      {lines.length === 0 && <p className="page__loading">تعذّر تحميل الصفحة.</p>}
    </div>
  );
}
