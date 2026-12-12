import { useEffect, useMemo, useRef, useState } from 'react';
import { AyahView } from './components/AyahView';
import { Player } from './components/Player';
import { TafsirCard } from './components/TafsirCard';
import { PageStrip } from './components/PageStrip';
import { LEGEND } from './lib/tajweed';
import { IndexScreen } from './screens/IndexScreen';
import { BookmarksScreen } from './screens/BookmarksScreen';
import { PrayerScreen } from './screens/PrayerScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { KEYS, load, save, type Bookmark, type LastRead } from './lib/store';
import {
  fetchPage,
  fetchPageCount,
  fetchSurahList,
  fetchSurahText,
  fetchTajweedSource,
  searchQuran,
  RECITER,
  setReciter,
  type PageView,
  type SearchResult,
} from './data/quran';
import { arabicNumber } from './lib/timings';
import type { SurahEntry } from './data/types';
import { useReader } from './state/useReader';

const DESIGN = resolveDesign();
const PAGE_KEY = 'quran.page';
const TAJWEED_KEY = 'quran.tajweed';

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

function initialPage(): number {
  try {
    const raw = window.localStorage.getItem(PAGE_KEY);
    const parsed = raw === null ? Number.NaN : Number(raw);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 604) return parsed;
  } catch {
    // storage blocked
  }
  return 562;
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
  const [page, setPage] = useState<number>(initialPage);
  const [pageCount, setPageCount] = useState(604);
  const [view, setView] = useState<PageView | null>(null);
  const [audioSurah, setAudioSurah] = useState(67);
  const [nav, setNav] = useState<'mushaf' | 'index' | 'bookmarks' | 'prayer' | 'search' | 'settings'>('mushaf');
  const [tajweedOn, setTajweedOn] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(TAJWEED_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const [tajweedSource, setTajweedSource] = useState('');
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(() => load<Bookmark[]>(KEYS.bookmarks, []));
  const [last, setLast] = useState<LastRead | null>(() => load<LastRead | null>(KEYS.last, null));
  const [recent, setRecent] = useState<string[]>(() => load<string[]>(KEYS.recent, []));
  const [reciterCode, setReciterCode] = useState(RECITER.code);
  const [scale, setScale] = useState<number>(() => load<number>(KEYS.scale, 1));
  const [helpOn, setHelpOn] = useState<boolean>(() => load<string>(KEYS.helpSeen, 'on') !== 'off');
  const [helpOpen, setHelpOpen] = useState(true);
  const [shareNote, setShareNote] = useState('');

  const reader = useReader(audioSurah, reciterCode);
  const basmala = useBasmala();
  const surahList = useSurahList();
  const ayahRef = useRef<number>(0);
  const dragRef = useRef<{ x: number; y: number; dx: number; active: boolean } | null>(null);
  const [drag, setDrag] = useState<{ dx: number; leaving: number | null }>({ dx: 0, leaving: null });

    const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [found, setFound] = useState<SearchResult | null>(null);
  const [jump, setJump] = useState<{ page: number; surah: number; ayah: number } | null>(null);
  const [showTafsir, setShowTafsir] = useState(false);
  const [showAudio, setShowAudio] = useState(false);

  useEffect(() => {
    document.documentElement.dataset['design'] = String(DESIGN);
  }, []);

  useEffect(() => {
    fetchTajweedSource().then(setTajweedSource).catch(() => setTajweedSource(''));
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(TAJWEED_KEY, tajweedOn ? 'on' : 'off');
    } catch {
      // storage blocked
    }
  }, [tajweedOn]);

  useEffect(() => {
    try {
      window.localStorage.setItem(KEYS.bookmarks, JSON.stringify(bookmarks));
    } catch {
      // storage blocked
    }
  }, [bookmarks]);

  useEffect(() => {
    fetchPageCount().then(setPageCount).catch(() => setPageCount(604));
  }, []);

  // the page is the unit of reading: load it, and point the reciter at its first surah
  useEffect(() => {
    let cancelled = false;
    fetchPage(page)
      .then((next) => {
        if (cancelled) return;
        setView(next);
        const first = next.blocks[0];
        if (first !== undefined) setAudioSurah(first.surah.number);
        window.scrollTo({ top: 0 });
      })
      .catch(() => {
        if (!cancelled) setView({ page, blocks: [], juz: 1 });
      });
    return () => {
      cancelled = true;
    };
  }, [page]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PAGE_KEY, String(page));
    } catch {
      // storage blocked
    }
  }, [page]);

  useEffect(() => {
    document.documentElement.style.setProperty('--read-scale', String(scale));
    save(KEYS.scale, scale);
  }, [scale]);

  // where he stopped: the page, and enough to show it in the index
  useEffect(() => {
    if (view === null || view.page !== page || view.blocks.length === 0) return;
    const next: LastRead = { page, surah: view.blocks[0]?.surah.name ?? '', juz: view.juz, at: Date.now() };
    setLast(next);
    save(KEYS.last, next);
  }, [view, page]);

  // follow the recitation, but only when the ayah actually changes
  useEffect(() => {
    if (!reader.playing || reader.activeAyah === ayahRef.current) return;
    ayahRef.current = reader.activeAyah;
    reader.selectAyah(reader.activeAyah);
  }, [reader.activeAyah, reader.playing, reader.selectAyah]);

  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      const target = event.target as HTMLElement | null;
      if (target !== null && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (event.key === ' ') {
        event.preventDefault();
        reader.toggle();
      }
      if (event.key === 'ArrowLeft') turn(1);
      if (event.key === 'ArrowRight') turn(-1);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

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
    if (jump === null || view === null || view.page !== jump.page) return;
    const target = document.getElementById(`ayah-${jump.surah}-${jump.ayah}`);
    if (target === null) return;
    setAudioSurah(jump.surah);
    reader.selectAyah(jump.ayah);
    target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    setJump(null);
  }, [jump, view, reader.selectAyah]);

  const tafsirText = useMemo(() => {
    if (reader.tafsir === null) return null;
    return reader.tafsir.ayahs.find((ayah) => ayah.ayah === reader.selectedAyah)?.text ?? null;
  }, [reader.tafsir, reader.selectedAyah]);

  function turn(delta: number): void {
    setPage((current) => Math.min(pageCount, Math.max(1, current + delta)));
  }

  /* the page follows the finger, and lets go into the page it was pulled toward */
  function onPointerDown(event: React.PointerEvent<HTMLElement>): void {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    dragRef.current = { x: event.clientX, y: event.clientY, dx: 0, active: false };
  }

  function onPointerMove(event: React.PointerEvent<HTMLElement>): void {
    const start = dragRef.current;
    if (start === null || drag.leaving !== null) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.active) {
      if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      start.active = true;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      window.getSelection()?.removeAllRanges();
      document.body.style.userSelect = 'none';
    }
    start.dx = dx;
    setDrag({ dx, leaving: null });
  }

  function endDrag(): void {
    const start = dragRef.current;
    dragRef.current = null;
    document.body.style.userSelect = '';
    if (start === null || !start.active) {
      setDrag({ dx: 0, leaving: null });
      return;
    }
    const dx = start.dx;
    if (Math.abs(dx) > 64) {
      const direction = dx > 0 ? 1 : -1;
      setDrag({ dx, leaving: direction });
      window.setTimeout(() => {
        turn(direction);
        setDrag({ dx: 0, leaving: null });
      }, 190);
    } else {
      setDrag({ dx: 0, leaving: null });
    }
  }

  function openSurah(surah: number): void {
    setNav('mushaf');
    // the index knows the page of the surah's first ayah
    const entry = surahList.find((item) => item.number === surah);
    const target = entry?.firstPage ?? 1;
    setPage(target);
    setAudioSurah(surah);
    reader.selectAyah(1);
  }

  function openHit(surah: number, ayah: number, targetPage: number): void {
    remember(query);
    setNav('mushaf');
    setQuery('');
    setFound(null);
    setAudioSurah(surah);
    reader.selectAyah(ayah);
    if (targetPage === page) {
      document.getElementById(`ayah-${surah}-${ayah}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    } else {
      setPage(targetPage);
      setJump({ page: targetPage, surah, ayah });
    }
  }

  function openPage(target: number): void {
    setNav('mushaf');
    setPage(target);
  }

  function remember(term: string): void {
    const clean = term.trim();
    if (clean.length < 2) return;
    setRecent((current) => {
      const next = [clean, ...current.filter((item) => item !== clean)].slice(0, 8);
      save(KEYS.recent, next);
      return next;
    });
  }

  async function share(): Promise<void> {
    const url = 'https://mostafaa963.github.io/quran-app/';
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: 'المصحف', url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareNote('اتنسخ رابط التطبيق.');
    } catch {
      setShareNote(url);
    }
  }

  const isBookmarked = bookmarks.some((item) => item.page === page);

  function toggleBookmark(): void {
    setBookmarks((current) => {
      if (current.some((item) => item.page === page)) return current.filter((item) => item.page !== page);
      const first = view?.blocks[0];
      return [
        { page, surah: first?.surah.name ?? '', juz: view?.juz ?? 1, at: Date.now() },
        ...current,
      ];
    });
  }


  const playerNode = (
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
  );

  const tafsirNode = (
    <TafsirCard
      ayah={reader.selectedAyah}
      text={tafsirText}
      sourceName={reader.tafsir?.sourceName ?? null}
      status={reader.tafsirStatus}
      editionId={reader.editionId}
      onEdition={reader.setEdition}
      onPlayAyah={() => reader.playAyah(reader.selectedAyah)}
    />
  );

  const blocks = view?.blocks ?? [];
  const startsSurah = page === 1 || blocks[0]?.ayahs[0]?.number === 1;

  return (
    <div className={`app${nav === 'mushaf' ? '' : ' app--screen'}`}>
      <header className="topbar">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true">۩</span>
          <span className="brand__name">المصحف</span>
        </div>

        <nav className="nav" aria-label="التنقل">
          <button
            type="button"
            className={`nav__item${nav === 'mushaf' ? ' is-on' : ''}`}
            aria-current={nav === 'mushaf' ? 'page' : undefined}
            onClick={() => setNav('mushaf')}
          >
            المصحف
          </button>
          <button
            type="button"
            className={`nav__item${nav === 'index' ? ' is-on' : ''}`}
            aria-current={nav === 'index' ? 'page' : undefined}
            onClick={() => setNav('index')}
          >
            الفهرس
          </button>
          <button
            type="button"
            className={`nav__item${nav === 'bookmarks' ? ' is-on' : ''}`}
            aria-current={nav === 'bookmarks' ? 'page' : undefined}
            onClick={() => setNav('bookmarks')}
          >
            المرجعيات
          </button>
          <button
            type="button"
            className={`nav__item${nav === 'prayer' ? ' is-on' : ''}`}
            aria-current={nav === 'prayer' ? 'page' : undefined}
            onClick={() => setNav('prayer')}
          >
            الصلاة
          </button>
          <button
            type="button"
            className={`nav__item${nav === 'search' ? ' is-on' : ''}`}
            aria-current={nav === 'search' ? 'page' : undefined}
            onClick={() => setNav('search')}
          >
            البحث
          </button>
          <button
            type="button"
            className={`nav__item${nav === 'settings' ? ' is-on' : ''}`}
            aria-current={nav === 'settings' ? 'page' : undefined}
            onClick={() => setNav('settings')}
          >
            الإعدادات
          </button>
        </nav>

        {nav === 'mushaf' && (
        <div className="topbar__chips">
          <span className="chip">{reader.surah?.meta.revelation === 'madani' ? 'مدنية' : 'مكية'}</span>
          <span className="chip">{arabicNumber(reader.surah?.meta.ayahCount ?? 30)} آية</span>
        </div>
        )}
      </header>

      {nav === 'search' && (
        <section className="panel" aria-label="البحث في الآيات">
          <form
            className="search search--panel"
            onSubmit={(event) => {
              event.preventDefault();
              remember(query);
            }}
          >
            <span className="search__icon" aria-hidden="true">⌕</span>
            <input
              className="search__field"
              type="search"
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="ابحث في الآيات…"
              aria-label="بحث في آيات القرآن"
            />
          </form>
          {query.trim().length < 2 && recent.length > 0 && (
            <div className="recents">
              <p className="group">عمليات البحث الأخيرة</p>
              {recent.map((term) => (
                <button key={term} type="button" className="recents__item" onClick={() => setQuery(term)}>
                  {term}
                </button>
              ))}
              <button
                type="button"
                className="recents__clear"
                onClick={() => {
                  setRecent([]);
                  save(KEYS.recent, []);
                }}
              >
                مسح السجل
              </button>
            </div>
          )}
          <p className="results__count">
            {searching
              ? 'جارٍ البحث…'
              : found === null
                ? 'اكتب حرفين على الأقل، والبحث بيشتغل من غير نت.'
                : found.total === 0
                  ? 'مفيش نتيجة مطابقة'
                  : `${arabicNumber(found.total)} آية فيها «${query.trim()}»`}
          </p>
          {found !== null && found.hits.length > 0 && (
            <ul className="results__list">
              {found.hits.map((hit) => (
                <li key={`${hit.surah}-${hit.ayah}`}>
                  <button
                    type="button"
                    className="results__hit"
                    onClick={() => openHit(hit.surah, hit.ayah, hit.page)}
                  >
                    <span className="results__ref">
                      {hit.surahName} · الآية {arabicNumber(hit.ayah)} · صفحة {arabicNumber(hit.page)}
                    </span>
                    <span className="results__text">{hit.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {found !== null && found.total > found.hits.length && (
            <p className="results__more">
              أول {arabicNumber(found.hits.length)} نتيجة من {arabicNumber(found.total)}
            </p>
          )}
        </section>
      )}

      {nav === 'index' && (
        <IndexScreen
          surahs={surahList}
          current={audioSurah}
          last={last}
          onSurah={openSurah}
          onPage={openPage}
        />
      )}

      {nav === 'bookmarks' && (
        <BookmarksScreen
          items={bookmarks}
          onOpen={openPage}
          onRemove={(target) => setBookmarks((current) => current.filter((item) => item.page !== target))}
        />
      )}

      {nav === 'prayer' && <PrayerScreen />}

      {nav === 'settings' && (
        <SettingsScreen
          reciter={reciterCode}
          onReciter={(code) => {
            setReciter(code);
            setReciterCode(code);
          }}
          edition={reader.editionId}
          onEdition={reader.setEdition}
          rate={reader.rate}
          onRate={reader.setRate}
          scale={scale}
          onScale={setScale}
          tajweedOn={tajweedOn}
          onTajweed={setTajweedOn}
          helpOn={helpOn}
          onHelp={(on) => {
            setHelpOn(on);
            save(KEYS.helpSeen, on ? 'on' : 'off');
          }}
          onShare={() => void share()}
          shareNote={shareNote}
        />
      )}

      <main className="stage">
        {helpOn && helpOpen && (
          <div className="helpcard" role="note">
            اسحب الصفحة يمين أو شمال لتقليب الصفحات. اضغط على أي آية يظهر التفسير، وزرار «تجويد» يشغّل الألوان ويطفّيها.
            <br />
            <button type="button" onClick={() => setHelpOpen(false)}>تمام</button>
          </div>
        )}
        <div className="readbar">
          <p className="readbar__where">
            <span className="readbar__surah">سورة {blocks[0]?.surah.name ?? ''}</span>
            <span className="readbar__juz">الجزء {arabicNumber(view?.juz ?? 1)}</span>
          </p>
          <div className="readbar__actions">
            <button
              type="button"
              className={`readbar__btn readbar__btn--text${tajweedOn ? ' is-on' : ''}`}
              onClick={() => setTajweedOn((value) => !value)}
              aria-pressed={tajweedOn}
              aria-label="ألوان التجويد"
            >
              تجويد
            </button>
            <button
              type="button"
              className={`readbar__btn${isBookmarked ? ' is-on' : ''}`}
              onClick={toggleBookmark}
              aria-pressed={isBookmarked}
              aria-label={isBookmarked ? 'إزالة العلامة المرجعية' : 'وضع علامة مرجعية'}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M6.5 4h11v16l-5.5-4-5.5 4z"
                  fill={isBookmarked ? 'currentColor' : 'none'}
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button type="button" className="readbar__btn" onClick={() => setNav('search')} aria-label="بحث">
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="10.5" cy="10.5" r="5.8" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <path d="M15 15l4.6 4.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </div>
        <article
          className={`page${drag.dx !== 0 ? ' page--drag' : ''}${drag.leaving !== null ? ' page--leaving' : ''}`}
          aria-label="نص الصفحة"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          style={{
            transform: `translateX(${drag.leaving !== null ? drag.leaving * 105 : drag.dx}px)`,
            opacity: drag.dx === 0 ? 1 : Math.max(0.35, 1 - Math.abs(drag.dx) / 520),
          }}
        >
          {startsSurah && (
          <header className="page__head">
            <p className="page__kicker">
              {blocks.length > 1 ? blocks.map((block) => block.surah.name).join(' · ') : 'سورة'}
            </p>
            <h1 className="page__title">{blocks[0]?.surah.name ?? 'الملك'}</h1>
            <p className="page__rule" aria-hidden="true" />
            {page !== 1 && blocks[0]?.surah.number !== 9 && basmala !== '' && <p className="page__basmala">{basmala}</p>}
          </header>
          )}

          {view === null && <p className="page__loading">جارٍ تحضير الصفحة…</p>}

          {blocks.map((block) => (
            <ol className="ayat" key={block.surah.number}>
              {block.surah.number !== blocks[0]?.surah.number && (
                <li className="ayat__surah">
                  <span className="ayat__surah-name">{block.surah.name}</span>
                </li>
              )}
              {block.ayahs.map((ayah) => (
                <AyahView
                  key={`${block.surah.number}-${ayah.number}`}
                  idPrefix={`ayah-${block.surah.number}-`}
                  ayah={ayah}
                  activeAyah={block.surah.number === audioSurah ? reader.activeAyah : -1}
                  activeWord={block.surah.number === audioSurah ? reader.activeWord : null}
                  selectedAyah={block.surah.number === audioSurah ? reader.selectedAyah : -1}
                  playing={reader.playing}
                  tajweedOn={tajweedOn}
                  tafsirText={tafsirText}
                  tafsirSource={reader.tafsir?.sourceName ?? null}
                  onSelectAyah={(number) => {
                    if (block.surah.number !== audioSurah) setAudioSurah(block.surah.number);
                    reader.selectAyah(number);
                  }}
                  onPlayAyah={(number) => {
                    if (block.surah.number !== audioSurah) setAudioSurah(block.surah.number);
                    reader.playAyah(number);
                  }}
                />
              ))}
            </ol>
          ))}
        </article>
        {tajweedOn && (
          <aside className="legend" aria-label="دليل ألوان التجويد">
            <ul className="legend__list">
              {LEGEND.map((item) => (
                <li key={item.group} className="legend__item">
                  <span className="legend__dot" style={{ background: item.color }} aria-hidden="true" />
                  {item.label}
                </li>
              ))}
            </ul>
            {tajweedSource !== '' && <p className="legend__source">نص التجويد: {tajweedSource} · alquran.cloud</p>}
          </aside>
        )}
      </main>

      {DESIGN !== 1 && (
        <aside className="rail" aria-label="المشغّل والتفسير">
          {reader.audioOffline && (
            <p className="rail__offline">النص والتفسير شغالين من غير نت. الصوت محتاج اتصال.</p>
          )}
          {playerNode}
          {tafsirNode}
        </aside>
      )}

      <PageStrip
        page={page}
        pageCount={pageCount}
        playing={reader.playing}
        onPage={setPage}
        onToggle={reader.toggle}
      />

      {DESIGN === 1 && (
        <>
          {showAudio && (
            <div className="sheet" role="dialog" aria-label="المشغّل">
              {reader.audioOffline && (
                <p className="rail__offline">النص والتفسير شغالين من غير نت. الصوت محتاج اتصال.</p>
              )}
              {playerNode}
            </div>
          )}
          {showTafsir && (
            <div className="sheet" role="dialog" aria-label="التفسير">
              {tafsirNode}
            </div>
          )}
          <div className="controls">
            <button
              type="button"
              className={`controls__btn${showTafsir ? ' is-on' : ''}`}
              onClick={() => setShowTafsir((value) => !value)}
              aria-pressed={showTafsir}
            >
              <span className="controls__glyph" aria-hidden="true">۞</span>
              التفسير
            </button>
            <button
              type="button"
              className={`controls__btn${showAudio ? ' is-on' : ''}`}
              onClick={() => setShowAudio((value) => !value)}
              aria-pressed={showAudio}
            >
              <span className="controls__glyph" aria-hidden="true">▶</span>
              الصوت
            </button>
          </div>
        </>
      )}

      <footer className="sources">
        <span className="sources__label">المصادر</span>
        <a href="https://api.mp3quran.net" target="_blank" rel="noreferrer">النص والتلاوة والتوقيتات: mp3quran.net</a>
        <a href="https://alquran.cloud" target="_blank" rel="noreferrer">التفسير وصفحات المصحف: alquran.cloud</a>
      </footer>
    </div>
  );
}
