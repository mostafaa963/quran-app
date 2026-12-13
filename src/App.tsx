import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AyahView } from './components/AyahView';
import { TafsirCard } from './components/TafsirCard';
import { PageStrip } from './components/PageStrip';
import { Player } from './components/Player';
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

type Turn = {
  dir: 1 | -1;
  target: number;
  view: PageView | null;
  offset: number;
  angle: number;
  phase: 'follow' | 'settle' | 'back';
};

type TurnStyle = 'curl' | 'none';

/** how far a page folds at the end of a turn */
const CURL_MAX = 78;


type TabId = 'mushaf' | 'index' | 'bookmarks' | 'prayer' | 'search' | 'settings';

const TABS: { id: TabId; label: string; icon: ReactNode }[] = [
  {
    id: 'mushaf',
    label: 'المصحف',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z" />
        <path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5A1.5 1.5 0 0 0 20 18.5z" />
      </svg>
    ),
  },
  {
    id: 'index',
    label: 'الفهرس',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
        <path d="M4 6h16M4 12h16M4 18h10" />
      </svg>
    ),
  },
  {
    id: 'bookmarks',
    label: 'المرجعيات',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
        <path d="M6.5 4h11v16l-5.5-4-5.5 4z" />
      </svg>
    ),
  },
  {
    id: 'prayer',
    label: 'الصلاة',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 20v-6a8 8 0 0 1 16 0v6" />
        <path d="M9 20v-4a3 3 0 0 1 6 0v4" />
        <path d="M3 20h18" />
      </svg>
    ),
  },
  {
    id: 'search',
    label: 'البحث',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
        <circle cx="10.5" cy="10.5" r="5.8" />
        <path d="M15 15l4.6 4.6" />
      </svg>
    ),
  },
  {
    id: 'settings',
    label: 'الإعدادات',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
        <path d="M5 7h9M18 7h1M5 12h3M12 12h7M5 17h8M17 17h2" />
        <circle cx="16" cy="7" r="2" />
        <circle cx="10" cy="12" r="2" />
        <circle cx="15" cy="17" r="2" />
      </svg>
    ),
  },
];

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
  const [shareNote, setShareNote] = useState('');
  const [audioNote, setAudioNote] = useState(false);
  const textRef = useRef<HTMLElement | null>(null);

  const reader = useReader(audioSurah, reciterCode);
  const basmala = useBasmala();
  const surahList = useSurahList();
  const ayahRef = useRef<number>(0);
  const dragRef = useRef<{ x: number; y: number; dx: number; active: boolean } | null>(null);
  const viewCache = useRef(new Map<number, PageView>());
  const fitCache = useRef(new Map<string, number>());
  const incomingRef = useRef<HTMLDivElement | null>(null);
  const fromTurn = useRef(false);
  const [turn, setTurn] = useState<Turn | null>(null);
  const [animateIn, setAnimateIn] = useState(false);
  const [fontEpoch, setFontEpoch] = useState(0);
  const [turnStyle, setTurnStyle] = useState<TurnStyle>(() => load<TurnStyle>('quran.turn', 'curl'));

    const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [found, setFound] = useState<SearchResult | null>(null);
  const [jump, setJump] = useState<{ page: number; surah: number; ayah: number } | null>(null);
  const [showTafsir, setShowTafsir] = useState(false);
  const [showPlayer, setShowPlayer] = useState(false);

  useEffect(() => {
    document.documentElement.dataset['design'] = String(DESIGN);
  }, []);

  useEffect(() => {
    save('quran.turn', turnStyle);
  }, [turnStyle]);

  // the Quran face decides how much text fits a page, so every measurement it changes is thrown away
  useEffect(() => {
    let alive = true;
    const fonts = document.fonts;
    if (fonts === undefined) return;
    const reland = (): void => {
      if (!alive) return;
      fitCache.current.clear();
      setFontEpoch((epoch) => epoch + 1);
    };
    fonts.load("20px 'KFGQPC Hafs V3'", 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ').then(reland).catch(reland);
    fonts.addEventListener('loadingdone', reland);
    return () => {
      alive = false;
      fonts.removeEventListener('loadingdone', reland);
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('is-reading', nav === 'mushaf');
  }, [nav]);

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
    const cached = viewCache.current.get(page);
    if (cached !== undefined) {
      setView(cached);
      const first = cached.blocks[0];
      if (first !== undefined) setAudioSurah(first.surah.number);
      window.scrollTo({ top: 0 });
      return () => {
        cancelled = true;
      };
    }
    fetchPage(page)
      .then((next) => {
        viewCache.current.set(page, next);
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

  // the pages either side are warmed while he reads, so a turn shows text at once
  useEffect(() => {
    if (nav !== 'mushaf' || view === null) return;
    const wanted = [page + 1, page - 1, page + 2].filter(
      (target) => target >= 1 && target <= pageCount && !viewCache.current.has(target),
    );
    if (wanted.length === 0) return;
    let cancelled = false;
    const id = window.setTimeout(() => {
      for (const target of wanted) {
        fetchPage(target)
          .then((next) => {
            if (!cancelled) viewCache.current.set(target, next);
          })
          .catch(() => {
            // a page that will not load is retried when it is actually opened
          });
      }
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [nav, view, page, pageCount]);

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
      if (event.key === 'ArrowLeft') turnPage(1);
      if (event.key === 'ArrowRight') turnPage(-1);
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

  function pageWidth(): number {
    return textRef.current?.clientWidth ?? window.innerWidth;
  }

  /** the page a turn would land on, with its text if it has already been warmed */
  function preview(dir: 1 | -1): { target: number; view: PageView | null } | null {
    const target = page + dir;
    if (target < 1 || target > pageCount) return null;
    const cached = viewCache.current.get(target) ?? null;
    if (cached === null) {
      fetchPage(target)
        .then((next) => viewCache.current.set(target, next))
        .catch(() => undefined);
    }
    return { target, view: cached };
  }

  function commit(target: number): void {
    fromTurn.current = true;
    setShowTafsir(false);
    setShowPlayer(false);
    setTurn(null);
    setPage(target);
    // the page that slid in is already in hand: show it in the same frame, so the old page never comes back
    const cached = viewCache.current.get(target);
    if (cached !== undefined) {
      setView(cached);
      const first = cached.blocks[0];
      if (first !== undefined) setAudioSurah(first.surah.number);
      window.scrollTo({ top: 0 });
    }
  }

  function slideTo(target: number, dir: 1 | -1): void {
    if (target === page) return;
    const cached = viewCache.current.get(target) ?? null;
    setShowTafsir(false);
    setShowPlayer(false);
    if (cached === null || turnStyle === 'none') {
      commit(target);
      return;
    }
    setTurn({ dir, target, view: cached, offset: dir * pageWidth(), angle: CURL_MAX, phase: 'settle' });
    window.setTimeout(() => commit(target), 240);
  }

  function turnPage(delta: number): void {
    if (turn !== null) return;
    const dir: 1 | -1 = delta > 0 ? 1 : -1;
    const next = preview(dir);
    if (next === null) return;
    slideTo(next.target, dir);
  }

  /* the page follows the finger, and the next page waits underneath it */
  function onPointerDown(event: React.PointerEvent<HTMLElement>): void {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (turn !== null) return;
    dragRef.current = { x: event.clientX, y: event.clientY, dx: 0, active: false };
  }

  function onPointerMove(event: React.PointerEvent<HTMLElement>): void {
    const start = dragRef.current;
    if (start === null) return;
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
    const dir: 1 | -1 = dx > 0 ? 1 : -1;
    const angle = Math.min(CURL_MAX, (Math.abs(dx) / pageWidth()) * CURL_MAX * 1.4);
    if (turn !== null && turn.dir === dir && turn.target === page + dir) {
      setTurn({ ...turn, offset: dx, angle, phase: 'follow' });
      return;
    }
    const next = preview(dir);
    setTurn({
      dir,
      target: next?.target ?? page,
      view: next?.view ?? null,
      offset: dx,
      angle,
      phase: 'follow',
    });
  }

  function endDrag(): void {
    const start = dragRef.current;
    dragRef.current = null;
    document.body.style.userSelect = '';
    if (start === null || !start.active) {
      if (turn !== null) setTurn(null);
      return;
    }
    if (turn === null) return;
    const dx = start.dx;
    const moved = turn.target !== page;
    if (moved && Math.abs(dx) > 64) {
      const target = turn.target;
      if (turn.view === null || turnStyle === 'none') {
        commit(target);
        return;
      }
      setTurn({ ...turn, offset: turn.dir * pageWidth(), angle: CURL_MAX, phase: 'settle' });
      window.setTimeout(() => commit(target), 240);
    } else {
      setTurn({ ...turn, offset: 0, angle: 0, phase: 'back' });
      window.setTimeout(() => setTurn(null), 230);
    }
  }

  function openSurah(surah: number): void {
    setNav('mushaf');
    // the index knows the page of the surah's first ayah
    const entry = surahList.find((item) => item.number === surah);
    const target = entry?.firstPage ?? 1;
    slideTo(target, target >= page ? 1 : -1);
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
      slideTo(targetPage, targetPage >= page ? 1 : -1);
      setJump({ page: targetPage, surah, ayah });
    }
  }

  function onPlay(): void {
    if (reader.audioOffline && !reader.playing) {
      setAudioNote(true);
      window.setTimeout(() => setAudioNote(false), 3500);
      return;
    }
    reader.toggle();
    setShowPlayer(true);
    setShowTafsir(false);
  }

  // the page text takes the largest size that still fits the screen, so a page reads without scrolling.
  // The size a page needs is measured once and remembered, so a turn never resizes the text after it shows.
  function fitKey(target: number, box: HTMLElement): string {
    return `${target}|${scale}|${tajweedOn ? 1 : 0}|${box.clientWidth}x${box.clientHeight}`;
  }

  function fitInto(host: HTMLElement, key: string): void {
    const known = fitCache.current.get(key);
    if (known !== undefined) {
      host.style.setProperty('--fit', String(known));
      return;
    }
    let low = 15;
    let high = Math.round(30 * scale);
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      host.style.setProperty('--fit', String(mid));
      if (host.scrollHeight <= host.clientHeight + 1) low = mid;
      else high = mid - 1;
    }
    host.style.setProperty('--fit', String(low));
    fitCache.current.set(key, low);
  }

  useLayoutEffect(() => {
    if (nav !== 'mushaf' || view === null) return;
    const box = textRef.current;
    if (box === null) return;
    const fit = (): void => {
      fitInto(box, fitKey(view.page, box));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, [nav, view, tajweedOn, scale, showTafsir, showPlayer, fontEpoch]);

  // the page sliding in is measured while it is still off to the side
  useLayoutEffect(() => {
    if (nav !== 'mushaf' || turn === null || turn.view === null) return;
    const layer = incomingRef.current;
    if (layer === null) return;
    fitInto(layer, fitKey(turn.target, layer));
  }, [nav, turn?.target, turn?.view, tajweedOn, scale, showTafsir, showPlayer, fontEpoch]);

  useLayoutEffect(() => {
    if (nav !== 'mushaf' || view === null) return;
    if (fromTurn.current) {
      fromTurn.current = false;
      setAnimateIn(false);
      return;
    }
    setAnimateIn(true);
    const id = window.setTimeout(() => setAnimateIn(false), 260);
    return () => window.clearTimeout(id);
  }, [nav, view?.page]);

  function openPage(target: number): void {
    setNav('mushaf');
    slideTo(target, target >= page ? 1 : -1);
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

  const titleText = `سورة ${blocks[0]?.surah.name ?? ''}، الجزء ${arabicNumber(view?.juz ?? 1)}`;

  function renderBody(v: PageView, prefix: string, live: boolean) {
    const b = v.blocks;
    const starts = v.page === 1 || b[0]?.ayahs[0]?.number === 1;
    return (
      <>
        {starts && b[0] !== undefined && (
          <header className="page__head">
            <div className="surah-band">
              <span className="surah-band__side">{b[0].surah.revelation === 'makki' ? 'مكية' : 'مدنية'}</span>
              <span className="surah-band__name">
                <span className="surah-band__mark" aria-hidden="true">◆</span>
                سورة {b[0].surah.name}
                <span className="surah-band__mark" aria-hidden="true">◆</span>
              </span>
              <span className="surah-band__side surah-band__side--count">
                الآيات {arabicNumber(b[0].surah.ayahCount)}
              </span>
            </div>
            {v.page !== 1 && b[0].surah.number !== 9 && basmala !== '' && (
              <p className="page__basmala">{basmala}</p>
            )}
          </header>
        )}
        {b.map((block) => (
          <ol className="ayat" key={block.surah.number}>
            {block.surah.number !== b[0]?.surah.number && (
              <li className="ayat__surah">
                <span className="ayat__surah-name">{block.surah.name}</span>
              </li>
            )}
            {block.ayahs.map((ayah) => (
              <AyahView
                key={`${block.surah.number}-${ayah.number}`}
                idPrefix={`${prefix}${block.surah.number}-`}
                ayah={ayah}
                activeAyah={live && block.surah.number === audioSurah ? reader.activeAyah : -1}
                activeWord={live && block.surah.number === audioSurah ? reader.activeWord : null}
                selectedAyah={live && block.surah.number === audioSurah ? reader.selectedAyah : -1}
                playing={live && reader.playing}
                tajweedOn={tajweedOn}
                tafsirText={live ? tafsirText : null}
                tafsirSource={reader.tafsir?.sourceName ?? null}
                onSelectAyah={(number) => {
                  if (!live) return;
                  if (block.surah.number !== audioSurah) setAudioSurah(block.surah.number);
                  reader.selectAyah(number);
                  setShowTafsir(true);
                  setShowPlayer(false);
                }}
                onPlayAyah={(number) => {
                  if (!live) return;
                  if (block.surah.number !== audioSurah) setAudioSurah(block.surah.number);
                  reader.playAyah(number);
                }}
              />
            ))}
          </ol>
        ))}
      </>
    );
  }

  if (nav === 'mushaf') {
    return (
      <div className="reading">
        <header className="rbar">
          <button type="button" className="rbar__btn" onClick={() => setNav('index')} aria-label="الفهرس والقوائم">
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <h1 className="rbar__title">{titleText}</h1>
          <button
            type="button"
            className={`rbar__btn${isBookmarked ? ' is-on' : ''}`}
            onClick={toggleBookmark}
            aria-pressed={isBookmarked}
            aria-label={isBookmarked ? 'إزالة العلامة المرجعية' : 'وضع علامة مرجعية'}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6.5 4h11v16l-5.5-4-5.5 4z" fill={isBookmarked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
            </svg>
          </button>
          <button type="button" className="rbar__btn" onClick={() => setNav('search')} aria-label="بحث">
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="5.8" fill="none" stroke="currentColor" strokeWidth="1.9" />
              <path d="M15 15l4.6 4.6" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <main className="rtext" ref={textRef}>
          {turn !== null && turn.view !== null && turnStyle === 'curl' && (
            <div className="rtext__layer" ref={incomingRef} aria-hidden="true">
              <article className="page">{renderBody(turn.view, 'ghost-', false)}</article>
            </div>
          )}
          <article
            className={`page${turn !== null && turn.phase === 'follow' ? ' page--drag' : ''}${turn !== null && turnStyle === 'curl' ? ' page--curl' : ''}${animateIn ? ' page--enter' : ''}`}
            aria-label="نص الصفحة"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            style={
              turn === null || turnStyle !== 'curl'
                ? undefined
                : {
                    transform: `rotateY(${-turn.dir * turn.angle}deg)`,
                    transformOrigin: turn.dir === 1 ? 'right center' : 'left center',
                    opacity: 1,
                    transition:
                      turn.phase === 'follow'
                        ? 'none'
                        : 'transform 240ms cubic-bezier(.2,.7,.3,1)',
                  }
            }
          >
            {view === null && <p className="page__loading">جارٍ تحضير الصفحة…</p>}
            {view !== null && renderBody(view, 'ayah-', true)}
            {turn !== null && turnStyle === 'curl' && (
              <span
                className="page__shade"
                aria-hidden="true"
                style={{
                  opacity: turn.angle / CURL_MAX,
                  background:
                    turn.dir === 1
                      ? 'linear-gradient(to left, rgba(56, 42, 18, 0.34), rgba(56, 42, 18, 0.06) 42%, transparent 72%)'
                      : 'linear-gradient(to right, rgba(56, 42, 18, 0.34), rgba(56, 42, 18, 0.06) 42%, transparent 72%)',
                  transition: turn.phase === 'follow' ? 'none' : 'opacity 240ms linear',
                }}
              />
            )}
          </article>
        </main>

        {showTafsir && (
          <section className="rsheet" role="dialog" aria-label="التفسير">
            <div className="rsheet__bar">
              <button type="button" className="rsheet__close" onClick={() => setShowTafsir(false)} aria-label="إغلاق التفسير">
                ✕
              </button>
            </div>
            {tafsirNode}
          </section>
        )}

        {showPlayer && (
          <section className="rsheet" role="dialog" aria-label="المشغّل">
            <div className="rsheet__bar">
              <button type="button" className="rsheet__close" onClick={() => setShowPlayer(false)} aria-label="إغلاق المشغّل">
                ✕
              </button>
            </div>
            {playerNode}
          </section>
        )}

        {audioNote && <p className="rnote">الصوت محتاج اتصال بالنت. النص والتفسير شغالين من غير نت.</p>}

        <PageStrip
          page={page}
          pageCount={pageCount}
          playing={reader.playing}
          onPage={openPage}
          onToggle={onPlay}
        />
      </div>
    );
  }

  return (
    <div className="app app--screen">
      <header className="topbar">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true">۩</span>
          <span className="brand__name">المصحف</span>
        </div>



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
          tajweedSource={tajweedSource}
          onShare={() => void share()}
          shareNote={shareNote}
          turnStyle={turnStyle}
          onTurnStyle={setTurnStyle}
          surahs={surahList}
          reciterName={RECITER.name}
        />
      )}

      <nav className="tabbar" aria-label="التنقل">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`tabbar__item${nav === tab.id ? ' is-on' : ''}`}
            aria-current={nav === tab.id ? 'page' : undefined}
            onClick={() => setNav(tab.id)}
          >
            {tab.icon}
            <span className="tabbar__label">{tab.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
