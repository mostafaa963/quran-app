import { useEffect, useMemo, useState } from 'react';
import { fetchJuzStarts, fetchPageJuz } from '../data/quran';
import type { SurahEntry } from '../data/types';
import { arabicNumber } from '../lib/timings';
import { since, type LastRead } from '../lib/store';

interface IndexScreenProps {
  surahs: SurahEntry[];
  current: number;
  last: LastRead | null;
  onSurah: (surah: number) => void;
  onPage: (page: number) => void;
}

type Tab = 'surahs' | 'juz';

export function IndexScreen({ surahs, current, last, onSurah, onPage }: IndexScreenProps) {
  const [tab, setTab] = useState<Tab>('surahs');
  const [filter, setFilter] = useState('');
  const [pageJuz, setPageJuz] = useState<number[]>([]);
  const [juzStarts, setJuzStarts] = useState<{ juz: number; surah: number; ayah: number; page: number }[]>([]);

  useEffect(() => {
    fetchPageJuz().then(setPageJuz).catch(() => setPageJuz([]));
    fetchJuzStarts().then(setJuzStarts).catch(() => setJuzStarts([]));
  }, []);

  const needle = filter.trim();
  const shown = useMemo(
    () =>
      needle === ''
        ? surahs
        : surahs.filter((entry) => entry.name.includes(needle) || String(entry.number) === needle),
    [needle, surahs],
  );

  let lastJuz = 0;

  return (
    <section className="panel index" aria-label="فهرس المصحف">
      <div className="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'surahs'}
          className={`tabs__item${tab === 'surahs' ? ' is-on' : ''}`}
          onClick={() => setTab('surahs')}
        >
          السور
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'juz'}
          className={`tabs__item${tab === 'juz' ? ' is-on' : ''}`}
          onClick={() => setTab('juz')}
        >
          الأجزاء
        </button>
      </div>

      {tab === 'surahs' && (
        <>
          {last !== null && (
            <div className="resume">
              <p className="group">متابعة القراءة</p>
              <button type="button" className="resume__row" onClick={() => onPage(last.page)}>
                <span className="resume__text">
                  <span className="resume__name">سورة {last.surah}</span>
                  <span className="resume__when">
                    {since(last.at)} · الجزء {arabicNumber(last.juz)}
                  </span>
                </span>
                <span className="resume__page">{arabicNumber(last.page)}</span>
              </button>
            </div>
          )}

          <input
            className="drawer__filter"
            type="search"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="اسم السورة أو رقمها"
            aria-label="تصفية السور"
          />

          <ol className="rows">
            {shown.map((entry) => {
              const juz = pageJuz[entry.firstPage - 1] ?? 0;
              const header = needle === '' && juz !== 0 && juz !== lastJuz;
              if (header) lastJuz = juz;
              return (
                <li key={entry.number}>
                  {header && <p className="group">الجزء {arabicNumber(juz)}</p>}
                  <button
                    type="button"
                    className={`row${entry.number === current ? ' is-current' : ''}`}
                    onClick={() => onSurah(entry.number)}
                  >
                    <span className="row__num">{arabicNumber(entry.number)}</span>
                    <span className="row__name">سورة {entry.name}</span>
                    <span className="row__meta">
                      {entry.ayahCount === 7 ? '٧ آيات' : `${arabicNumber(entry.ayahCount)} آية`}
                    </span>
                    <span className="row__page">{arabicNumber(entry.firstPage)}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </>
      )}

      {tab === 'juz' && (
        <ol className="rows">
          {juzStarts.map((item) => {
            const surah = surahs.find((entry) => entry.number === item.surah);
            return (
              <li key={item.juz}>
                <button type="button" className="row" onClick={() => onPage(item.page)}>
                  <span className="row__num">{arabicNumber(item.juz)}</span>
                  <span className="row__name">الجزء {arabicNumber(item.juz)}</span>
                  <span className="row__meta">
                    {surah === undefined ? '' : `${surah.name} · ${arabicNumber(item.ayah)}`}
                  </span>
                  <span className="row__page">{arabicNumber(item.page)}</span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
