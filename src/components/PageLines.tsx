import { useEffect, useState } from 'react';
import { fetchLayout, LINES_PER_PAGE, type LayoutLine } from '../lib/layout';
import { pageFont } from '../lib/page-font';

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
  /** the basmala as printed, shown on the line under a surah's band */
  basmala: string;
}

/**
 * A page drawn as the print draws it: fifteen fixed lines, each word in its place.
 * The line boxes are equal so the page fills its box exactly, whatever the page holds.
 */
export function PageLines({ page, onPick, band, basmala }: PageLinesProps) {
  const [lines, setLines] = useState<LayoutLine[] | null>(null);
  const [printFont, setPrintFont] = useState<string | null>(null);

  // the page's own print font, when it is already on the device: the same words then
  // sit in the same lines at the size the paper uses
  useEffect(() => {
    let wanted = false;
    try {
      wanted = new URLSearchParams(window.location.search).get('qcf') === '1';
    } catch {
      wanted = false;
    }
    if (!wanted) {
      setPrintFont(null);
      return;
    }
    let alive = true;
    pageFont(page)
      .then((family) => {
        if (alive) setPrintFont(family);
      })
      .catch(() => {
        if (alive) setPrintFont(null);
      });
    return () => {
      alive = false;
    };
  }, [page]);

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
  const basmalaRows = new Set<number>();
  for (let row = 1; row <= LINES_PER_PAGE; row += 1) {
    const line = byLine.get(row);
    if (line !== undefined) {
      rows.push({ row, line });
      continue;
    }
    const nextStart = [...starts.keys()].filter((at) => at > row).sort((a, b) => a - b)[0];
    // one band per gap: the first empty line of a run carries it, the next the basmala
    const firstOfRun = row === 1 || byLine.has(row - 1);
    const surahNumber = nextStart === undefined || !firstOfRun ? undefined : starts.get(nextStart);
    rows.push({ row, surah: surahNumber });
    if (surahNumber !== undefined && surahNumber !== 9 && surahNumber !== 1) {
      const free = nextStart === undefined ? LINES_PER_PAGE : nextStart;
      for (let at = row + 1; at < free; at += 1) {
        if (!byLine.has(at)) {
          basmalaRows.add(at);
          break;
        }
      }
    }
  }

  return (
    <div className={`plines${printFont === null ? '' : ' plines--print'}`} aria-label="نص الصفحة" style={printFont === null ? undefined : { fontFamily: printFont }}>
      {rows.map((slot) => {
        if (basmalaRows.has(slot.row)) {
          return (
            <p className="pline pline--basmala" key={slot.row} style={{ gridRow: slot.row }}>
              {basmala}
            </p>
          );
        }
        if (slot.line !== undefined) {
          return (
            <p className="pline" key={slot.row} style={{ gridRow: slot.row }}>
              {slot.line.words.map((word, index) =>
                word.k === 'end' ? (
                  <span className="pline__marker" key={`${slot.row}-${index}`}>
                    {printFont === null ? word.t : word.c}
                  </span>
                ) : (
                  <span
                    className="pline__word"
                    key={`${slot.row}-${index}`}
                    onClick={() => onPick(word.s)}
                    role="button"
                    tabIndex={-1}
                  >
                    {printFont === null ? word.t : word.c}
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
