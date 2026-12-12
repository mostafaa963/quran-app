import { useEffect, useMemo, useRef, useState } from 'react';
import { AyahView } from './components/AyahView';
import { Player } from './components/Player';
import { TafsirCard } from './components/TafsirCard';
import { fetchSurahList, fetchSurahText, searchQuran, type SearchResult } from './data/quran';
import { arabicNumber } from './lib/timings';
import type { SurahEntry } from './data/types';
import { useReader } from './state/useReader';

const DESIGN = resolveDesign();
const SURAH_KEY = 'quran.surah';

function resolveDesign(): 1 | 2 | 3 | 4 | 5 {
  try {
    const value = new URLSearchParams(window.location.search).get('design');
    if (value === '2') return 2;
    if (value === '3') return 3;
    if (value === '4') return 4;
    if (value === '5') return 5;
  } catch {
    // no URL access: default direction
  }
  return 1;
}

function initialSurah(): number {
  try {
    const raw = window.localStorage.getItem(SURAH_KEY);
    const parsed = raw === null ? Number.NaN : Number(raw);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 114) return parsed;
  } catch {
    // storage blocked
  }
  return 67;
}

/** The basmala comes from the same edition as the page, read off Al-Fatiha 1:1. */
function useBasmala(): string {
  const [basmala, setBasmala] = useState('');
  useEffect(() => {
    let cancelled = false;
    fetchSurahText(1)
      .then((text) => {
        const first = text.ayahs[0];
        if (cancelled || first === undefined) return;
        setBasmala(first.words.map((word) => word.uthmani).join(' '));
      })
      .catch(() => {
        if (!cancelled) setBasmala('');
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return basmala;
}

/** The index of surahs, loaded once from the same catalogue as the text. */
function useSurahList(): SurahEntry[] {
  const [list, setList] = useState<SurahEntry[]>([]);
  useEffect(() => {
    let cancelled = false;
    fetchSurahList()
      .then((next) => {
        if (!cancelled) setList(next);
      })
      .catch(() => {
        if (!cancelled) setList([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return list;
}

export default function App() {
  const [surahNumber, setSurahNumber] = useState<number>(initialSurah);
  const reader = useReader(surahNumber);
  const basmala = useBasmala();
  const surahList = useSurahList();
  const ayahRef = useRef<number>(0);

  const [indexOpen, setIndexOpen] = useState(false);
  const [indexFilter, setIndexFilter] = useState('');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [found, setFound] = useState<SearchResult | null>(null);
  const [jump, setJump] = useState<{ surah: number; ayah: number } | null>(null);

  useEffect(() => {
    document.documentElement.dataset['design'] = String(DESIGN);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(SURAH_KEY, String(surahNumber));
    } catch {
      // storage blocked: the choice still holds for this session
    }
  }, [surahNumber]);

  // follow the recitation, but only when the ayah actually changes
  useEffect(() => {
    if (!reader.playing || reader.activeAyah === ayahRef.current) return;
    ayahRef.current = reader.activeAyah;
    reader.selectAyah(reader.activeAyah);
    document.getElementById(`ayah-${reader.activeAyah}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [reader.activeAyah, reader.playing, reader.selectAyah]);

  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      const target = event.target as HTMLElement | null;
      if (target !== null && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (event.key === ' ') {
        event.preventDefault();
        reader.toggle();
      }
      if (event.key === 'ArrowLeft') reader.next();
      if (event.key === 'ArrowRight') reader.previous();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [reader]);

  // search runs on a debounce; the mushaf itself is never rewritten
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setFound(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    let cancelled = false;
    const timer = setTimeout(() => {
      searchQuran(trimmed)
        .then((result) => {
          if (!cancelled) {
            setFound(result);
            setSearching(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setFound({ total: 0, hits: [] });
            setSearching(false);
          }
        });
    }, 280);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  // land on the ayah a search result pointed at
  useEffect(() => {
    if (jump === null || reader.status !== 'ready' || jump.surah !== surahNumber) return;
    const target = document.getElementById(`ayah-${jump.ayah}`);
    if (target === null) return;
    reader.selectAyah(jump.ayah);
    target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    setJump(null);
  }, [jump, reader.status, reader.selectAyah, surahNumber]);

  const tafsirText = useMemo(() => {
    if (reader.tafsir === null) return null;
    return reader.tafsir.ayahs.find((ayah) => ayah.ayah === reader.selectedAyah)?.text ?? null;
  }, [reader.tafsir, reader.selectedAyah]);

  function openSurah(next: number, ayah?: number): void {
    setIndexOpen(false);
    setQuery('');
    setFound(null);
    if (next === surahNumber) {
      if (ayah !== undefined) {
        reader.selectAyah(ayah);
        document.getElementById(`ayah-${ayah}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
      return;
    }
    setSurahNumber(next);
    if (ayah !== undefined) setJump({ surah: next, ayah });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const filteredList = useMemo(() => {
    const needle = indexFilter.trim();
    if (needle === '') return surahList;
    return surahList.filter(
      (entry) => entry.name.includes(needle) || String(entry.number) === needle,
    );
  }, [indexFilter, surahList]);

  if (reader.status === 'error') {
    return (
      <div className="app app--message">
        <p className="message__title">تعذّر تحميل السورة</p>
        <p className="message__body">{reader.error}</p>
        <button type="button" className="message__retry" onClick={() => window.location.reload()}>
          إعادة المحاولة
        </button>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true">۩</span>
          <span className="brand__name">المصحف</span>
        </div>

        <div className="search">
          <span className="search__icon" aria-hidden="true">⌕</span>
          <input
            className="search__field"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="ابحث في الآيات…"
            aria-label="بحث في آيات القرآن"
          />
          {query.trim().length >= 2 && (
            <div className="results" role="listbox" aria-label="نتائج البحث">
              <p className="results__count">
                {searching
                  ? 'جارٍ البحث…'
                  : found === null
                    ? ''
                    : found.total === 0
                      ? 'مفيش نتيجة مطابقة'
                      : `${arabicNumber(found.total)} آية فيها «${query.trim()}»`}
              </p>
              {found !== null && found.hits.length > 0 && (
                <ul className="results__list">
                  {found.hits.map((hit) => (
                    <li key={`${hit.surah}-${hit.ayah}`}>
                      <button type="button" className="results__hit" onClick={() => openSurah(hit.surah, hit.ayah)}>
                        <span className="results__ref">
                          {hit.surahName} · الآية {arabicNumber(hit.ayah)}
                        </span>
                        <span className="results__text">{hit.text}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {found !== null && found.total > found.hits.length && (
                <p className="results__more">أول {arabicNumber(found.hits.length)} نتيجة من {arabicNumber(found.total)}</p>
              )}
            </div>
          )}
        </div>

        <div className="topbar__chips">
          <button type="button" className="chip chip--button" onClick={() => setIndexOpen(true)}>
            الفهرس
          </button>
          <span className="chip">{reader.surah?.meta.revelation === 'madani' ? 'مدنية' : 'مكية'}</span>
          <span className="chip">{arabicNumber(reader.surah?.meta.ayahCount ?? 30)} آية</span>
        </div>
      </header>

      <main className="stage">
        <article className="page" aria-label="نص السورة">
          <header className="page__head">
            <p className="page__kicker">سورة</p>
            <h1 className="page__title">{reader.surah?.meta.name ?? 'الملك'}</h1>
            <p className="page__rule" aria-hidden="true" />
            {basmala !== '' && <p className="page__basmala">{basmala}</p>}
          </header>

          {reader.status === 'loading' && <p className="page__loading">جارٍ تحميل النص والتلاوة…</p>}

          <ol className="ayat">
            {(reader.surah?.ayahs ?? []).map((ayah) => (
              <AyahView
                key={ayah.number}
                ayah={ayah}
                activeAyah={reader.activeAyah}
                activeWord={reader.activeWord}
                selectedAyah={reader.selectedAyah}
                playing={reader.playing}
                tafsirText={tafsirText}
                tafsirSource={reader.tafsir?.sourceName ?? null}
                onSelectAyah={reader.selectAyah}
                onPlayAyah={reader.playAyah}
              />
            ))}
          </ol>
        </article>

        <aside className="rail" aria-label="المشغّل والتفسير">
          {reader.audioOffline && (
            <p className="rail__offline">النص والتفسير شغالين من غير نت. الصوت محتاج اتصال.</p>
          )}
          <Player
            playing={reader.playing}
            timeMs={reader.timeMs}
            durationMs={reader.durationMs}
            activeAyah={reader.activeAyah}
            ayahCount={reader.surah?.meta.ayahCount ?? 30}
            rate={reader.rate}
            repeat={reader.repeat}
            onToggle={reader.toggle}
            onNext={reader.next}
            onPrevious={reader.previous}
            onSeek={reader.seekRatio}
            onRate={reader.setRate}
            onRepeat={reader.toggleRepeat}
          />

          <TafsirCard
            ayah={reader.selectedAyah}
            text={tafsirText}
            sourceName={reader.tafsir?.sourceName ?? null}
            status={reader.tafsirStatus}
            editionId={reader.editionId}
            onEdition={reader.setEdition}
            onPlayAyah={() => reader.playAyah(reader.selectedAyah)}
          />
        </aside>
      </main>

      <footer className="sources">
        <span className="sources__label">المصادر</span>
        <a href="https://api.mp3quran.net" target="_blank" rel="noreferrer">النص والتلاوة والتوقيتات: mp3quran.net</a>
        <a href="https://alquran.cloud" target="_blank" rel="noreferrer">التفسير وفهرس البحث: alquran.cloud</a>
      </footer>

      {indexOpen && (
        <div className="drawer" role="dialog" aria-modal="true" aria-label="فهرس السور">
          <button type="button" className="drawer__backdrop" aria-label="إغلاق" onClick={() => setIndexOpen(false)} />
          <div className="drawer__panel">
            <header className="drawer__head">
              <p className="drawer__title">فهرس السور</p>
              <button type="button" className="drawer__close" onClick={() => setIndexOpen(false)} aria-label="إغلاق">
                ✕
              </button>
            </header>
            <input
              className="drawer__filter"
              type="search"
              value={indexFilter}
              onChange={(event) => setIndexFilter(event.target.value)}
              placeholder="اسم السورة أو رقمها"
              aria-label="تصفية السور"
            />
            <ol className="drawer__list">
              {filteredList.map((entry) => (
                <li key={entry.number}>
                  <button
                    type="button"
                    className={`drawer__surah${entry.number === surahNumber ? ' is-current' : ''}`}
                    onClick={() => openSurah(entry.number)}
                  >
                    <span className="drawer__num">{arabicNumber(entry.number)}</span>
                    <span className="drawer__name">{entry.name}</span>
                    <span className="drawer__meta">
                      {entry.revelation === 'makki' ? 'مكية' : 'مدنية'} · {arabicNumber(entry.ayahCount)} آية
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
