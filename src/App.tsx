import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AyahView } from './components/AyahView';
import { TafsirCard } from './components/TafsirCard';
import { PageStrip } from './components/PageStrip';
import { PageLines } from './components/PageLines';
import { Player } from './components/Player';
import { SurahBand } from './components/SurahBand';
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
import { recordTurn, watchFrames } from './lib/perf';

type Ghost = { page: number; view: PageView } | null;

type Anim = { dir: 1 | -1; phase: 'settle' | 'back' };

type TurnStyle = 'slide' | 'none';




const DESIGN = resolveDesign();
const PAGE_KEY = 'quran.page';
const TAJWEED_KEY = 'quran.tajweed';

// The reader's box the mushaf was measured in, and the one type size that lets the
// densest page of all 604 keep the fifteen-line grid. Nothing per page.
const REF_WIDTH = 364;
const BASE_FIT = 19.6;
const MIN_SCALE = 0.8;
const MAX_SCALE = 2;

function resolveDesign(): 1 | 2 | 3 | 4 | 5 | 6 {
  try {
    const value = new URLSearchParams(window.location.search).get('design');
    if (value === '2') return 2;
    if (value === '3') return 3;
    if (value === '4') return 4;
    if (value === '5') return 5;
    if (value === '6') return 6;
  } catch {
    // no URL access: default direction
  }
  return 6;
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
      return window.localStorage.getItem(TAJWEED_KEY) === 'on';
    } catch {
      return false;
    }
  });
  const [tajweedSource, setTajweedSource] = useState('');
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(() => load<Bookmark[]>(KEYS.bookmarks, []));
  const [last, setLast] = useState<LastRead | null>(() => load<LastRead | null>(KEYS.last, null));
  const [recent, setRecent] = useState<string[]>(() => load<string[]>(KEYS.recent, []));
  const [reciterCode, setReciterCode] = useState(RECITER.code);
  // the type size slider is capped so the densest page still sits on the screen:
  // a stored value from an older build is pulled back into the range on load
  const [scale, setScale] = useState<number>(() => {
    const stored = load<number>(KEYS.scale, 1);
    if (!Number.isFinite(stored)) return 1;
    return Math.min(MAX_SCALE, Math.max(MIN_SCALE, stored));
  });
  const [shareNote, setShareNote] = useState('');
  const [audioNote, setAudioNote] = useState(false);
  const textRef = useRef<HTMLElement | null>(null);

  const reader = useReader(audioSurah, reciterCode);
  const basmala = useBasmala();
  const surahList = useSurahList();
  const ayahRef = useRef<number>(0);
  const dragRef = useRef<{ x: number; y: number; dx: number; active: boolean } | null>(null);
  const viewCache = useRef(new Map<number, PageView>());
  const prevLayerRef = useRef<HTMLDivElement | null>(null);
  const nextLayerRef = useRef<HTMLDivElement | null>(null);
  const pageElRef = useRef<HTMLElement | null>(null);
  const framesRef = useRef<number[]>([]);
  const instantRef = useRef(false);
  const followRef = useRef<{ dir: 1 | -1; ready: boolean } | null>(null);
  const offsetRef = useRef(0);
  const lastMoveRef = useRef<{ t: number; x: number; v: number }>({ t: 0, x: 0, v: 0 });
  const fromTurn = useRef(false);
  const [ghostPrev, setGhostPrev] = useState<Ghost>(null);
  const [ghostNext, setGhostNext] = useState<Ghost>(null);
  const [anim, setAnim] = useState<Anim | null>(null);
  const [screen, setScreen] = useState(0);
  const [screens, setScreens] = useState(1);
  const wantLastScreen = useRef(false);
  const screensRef = useRef(1);
  const perScreenRef = useRef(1);
  const lineRef = useRef(0);
  const measureTries = useRef(0);
  const [animateIn, setAnimateIn] = useState(false);
  // instant is the default: a cheap phone cannot repaint a page of text per frame,
  // so the page does not follow the finger unless the reader asks for it
  const [turnStyle, setTurnStyle] = useState<TurnStyle>(() => {
    const stored = load<string>('quran.turn', 'none');
    return stored === 'slide' ? 'slide' : 'none';
  });

    const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [found, setFound] = useState<SearchResult | null>(null);
  const [jump, setJump] = useState<{ page: number; surah: number; ayah: number } | null>(null);
  const [showTafsir, setShowTafsir] = useState(false);
  const [showPlayer, setShowPlayer] = useState(false);

  useEffect(() => {
    document.documentElement.dataset['design'] = String(DESIGN);
    watchFrames();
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
      setView((current) => (current === null ? current : { ...current }));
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
      if (textRef.current !== null) textRef.current.scrollTop = 0;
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

  /**
   * The page follows the finger by moving two already-painted layers. Nothing is
   * measured, laid out or repainted per frame: the text bitmaps are simply
   * composited at a new offset, which is what keeps a cheap phone smooth.
   */
  function applyFollow(dx: number, dir: 1 | -1): void {
    const page = pageElRef.current;
    if (page !== null) {
      page.classList.add('page--drag');
      page.style.transition = 'none';
      page.style.transform = `translate3d(${dx}px,0,0)`;
    }
    const layer = dir > 0 ? nextLayerRef.current : prevLayerRef.current;
    if (layer !== null) {
      layer.style.transition = 'none';
      layer.style.transform = `translate3d(calc(${dx}px - ${dir * 100}%),0,0)`;
    }
  }

  function pageWidth(): number {
    return textRef.current?.clientWidth ?? window.innerWidth;
  }

  function showSnapshot(dir: 1 | -1): void {
    const box = textRef.current;
    if (box !== null) box.scrollTop = 0;
    const layer = dir > 0 ? nextLayerRef.current : prevLayerRef.current;
    if (layer === null) return;
    layer.style.transition = 'none';
    layer.style.transform = '';
    layer.style.zIndex = '3';
  }

  useLayoutEffect(() => {
    for (const node of [prevLayerRef.current, nextLayerRef.current]) {
      if (node !== null) node.style.zIndex = '';
    }
  }, [page]);

  /** put the layers back where the finger is not: no transition, no leftover offset */
  function resetLayers(): void {
    for (const node of [pageElRef.current, prevLayerRef.current, nextLayerRef.current]) {
      if (node === null) continue;
      node.classList.remove('page--drag');
      node.style.transition = 'none';
      node.style.transform = '';
    }
  }

  function measureScreens(): void {
    const node = pageElRef.current;
    const box = textRef.current;
    if (node === null || box === null) return;
    const text = node.querySelector<HTMLElement>('.ayat');
    if (text === null) return;
    // a WebView can report a box before the page is laid out: measure again on the
    // next frame instead of trusting a zero, and give up gracefully after a while
    const boxH = Math.max(box.clientHeight, Math.round(box.getBoundingClientRect().height));
    const contentH = text.scrollHeight;
    const line = parseFloat(getComputedStyle(text).lineHeight);
    const usable = Number.isFinite(line) && line > 8 && boxH > 120 && contentH > 40;
    if (!usable) {
      if (measureTries.current < 12) {
        measureTries.current += 1;
        window.requestAnimationFrame(() => window.setTimeout(measureScreens, 60));
      }
      return;
    }
    measureTries.current = 0;
    const total = Math.max(1, Math.round(contentH / line));
    let perScreen = Math.max(1, Math.floor((boxH - 8) / line));
    // fewer than three lines on a screen cannot be right for a mushaf page
    if (perScreen < 3) perScreen = Math.max(1, Math.floor(boxH / Math.max(line, 1)));
    const count = Math.max(1, Math.ceil(total / perScreen));
    lineRef.current = line;
    perScreenRef.current = perScreen;
    node.dataset['screens'] = `${count}/${total}/${perScreen}/${Math.round(boxH)}`;
    const before = screensRef.current;
    screensRef.current = count;
    setScreens(count);
    setScreen((current) => {
      if (wantLastScreen.current) {
        wantLastScreen.current = false;
        return count - 1;
      }
      if (before !== count && before > 1) {
        const ratio = current / (before - 1);
        return Math.max(0, Math.min(count - 1, Math.round(ratio * (count - 1))));
      }
      return Math.min(current, count - 1);
    });
  }

  useLayoutEffect(() => {
    if (nav !== 'mushaf') return;
    measureScreens();
    const box = textRef.current;
    if (box === null) return;
    const observer = new ResizeObserver(() => measureScreens());
    observer.observe(box);
    return () => observer.disconnect();
  }, [nav, view, scale]);

  useLayoutEffect(() => {
    const node = pageElRef.current;
    if (node === null || anim !== null) return;
    const offset = screen * perScreenRef.current * lineRef.current;
    node.style.transition = 'none';
    node.style.transform = offset > 0 ? `translate3d(0,${-Math.round(offset)}px,0)` : '';
  }, [screen, anim, view, scale]);

  function commit(target: number): void {
    fromTurn.current = true;
    setShowTafsir(false);
    setShowPlayer(false);
    setAnim(null);
    resetLayers();
    setScreen(0);
    setScreens(1);
    setPage(target);
    // the page that slid in is already in hand: show it in the same frame, so the old page never comes back
    const cached = viewCache.current.get(target);
    if (cached !== undefined) {
      setView(cached);
      const first = cached.blocks[0];
      if (first !== undefined) setAudioSurah(first.surah.number);
      window.scrollTo({ top: 0 });
      if (textRef.current !== null) textRef.current.scrollTop = 0;
    }
  }

  function slideTo(target: number, dir: 1 | -1): void {
    if (target === page) return;
    setShowTafsir(false);
    setShowPlayer(false);
    const ghost = dir > 0 ? ghostNext : ghostPrev;
    const ready = ghost !== null && ghost.page === target;
    if (!ready || turnStyle === 'none') {
      commit(target);
      return;
    }
    setAnim({ dir, phase: 'settle' });
    window.setTimeout(() => commit(target), 190);
  }

  function turnPage(delta: number): void {
    if (anim !== null) return;
    const dir: 1 | -1 = delta > 0 ? 1 : -1;
    slideTo(page + dir, dir);
  }

  /* the page follows the finger; the neighbour is already painted underneath it */
  function onPointerDown(event: React.PointerEvent<HTMLElement>): void {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (anim !== null) return;
    dragRef.current = { x: event.clientX, y: event.clientY, dx: 0, active: false };
    lastMoveRef.current = { t: performance.now(), x: event.clientX, v: 0 };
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
      startFrames();
    }
    start.dx = dx;
    const dir: 1 | -1 = dx > 0 ? 1 : -1;
    const now = performance.now();
    const gap = now - lastMoveRef.current.t;
    if (gap > 0) {
      lastMoveRef.current = { t: now, x: event.clientX, v: (event.clientX - lastMoveRef.current.x) / gap };
    }
    offsetRef.current = dx;
    const ghost = dir > 0 ? ghostNext : ghostPrev;
    const ready = ghost !== null && ghost.page === page + dir;
    followRef.current = { dir, ready };
    if (ready && turnStyle === 'slide') applyFollow(dx, dir);
  }

  /** sample the real frame cadence while the finger is down */
  function startFrames(): void {
    framesRef.current = [];
    const tick = (time: number): void => {
      const list = framesRef.current;
      list.push(time);
      if (dragRef.current !== null && list.length < 240) window.requestAnimationFrame(tick);
    };
    window.requestAnimationFrame(tick);
  }

  /** a phone that cannot hold the frames gets an instant turn instead of a stutter */
  function framesAreSlow(): boolean {
    const list = framesRef.current;
    if (list.length < 5) return false;
    const gaps = list.slice(1).map((t, i) => t - (list[i] ?? t)).sort((a, b) => a - b);
    const p95 = gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * 0.95))] ?? 0;
    return p95 > 45;
  }

  function endDrag(): void {
    const start = dragRef.current;
    dragRef.current = null;
    document.body.style.userSelect = '';
    const follow = followRef.current;
    followRef.current = null;
    if (start === null || !start.active) {
      resetLayers();
      return;
    }
    const dx = start.dx;
    const dir: 1 | -1 = dx > 0 ? 1 : -1;
    const target = page + dir;
    const ready = follow !== null && follow.dir === dir && follow.ready;
    const speed = Math.abs(lastMoveRef.current.v);
    const flicked = speed > 0.35 && Math.abs(dx) > 18;
    const slow = framesAreSlow();
    if (slow) instantRef.current = true;
    const pass = target >= 1 && target <= pageCount && (Math.abs(dx) > 48 || flicked);
    if (pass) {
      if (screens > 1) {
        if (dir > 0 && screen < screens - 1) {
          setScreen(screen + 1);
          return;
        }
        if (dir < 0 && screen > 0) {
          setScreen(screen - 1);
          return;
        }
        if (dir < 0) wantLastScreen.current = true;
      }
      if (turnStyle === 'none' || !ready || instantRef.current || screens > 1) {
        const started = performance.now();
        showSnapshot(dir);
        window.requestAnimationFrame(() => {
          recordTurn(performance.now() - started);
          window.setTimeout(() => commit(target), 0);
        });
        return;
      }
      setAnim({ dir, phase: 'settle' });
      window.setTimeout(() => commit(target), 190);
      return;
    }
    if (!ready) {
      resetLayers();
      return;
    }
    setAnim({ dir, phase: 'back' });
    window.setTimeout(() => resetLayers(), 230);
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

  /*
   * One type size for the whole mushaf, the way a printed copy is set: no page ever
   * shrinks its own text to make it fit. The size is pinned at the width the mushaf
   * was measured at and scales with the reader, so all 604 pages keep the same
   * fifteen-line grid and the size slider moves every page by the same ratio.
   */
  useLayoutEffect(() => {
    if (nav !== 'mushaf') return;
    const box = textRef.current;
    if (box === null) return;
    const apply = (): void => {
      // measured on the page itself: the reader's padding is not text width
      const pageEl = box.querySelector<HTMLElement>('.page') ?? box;
      if (pageEl.clientWidth < 80 || pageEl.clientHeight < 80) return;
      const widthScale = pageEl.clientWidth / REF_WIDTH;
      box.style.setProperty('--fit', (BASE_FIT * scale * widthScale).toFixed(2));
      // a reader who asks for bigger text gets a scrollable page, never clipped words
      window.requestAnimationFrame(() => {
        const ay = pageEl.querySelector<HTMLElement>('.ayat');
        if (ay === null) return;
        box.classList.toggle('is-overflow', ay.scrollHeight > pageEl.clientHeight + 1);
      });
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(box);
    const pageEl = box.querySelector<HTMLElement>('.page');
    if (pageEl !== null) observer.observe(pageEl);
    return () => observer.disconnect();
  }, [nav, scale, view]);

  // both neighbours are rendered and fitted while the reader is idle, so a drag never
  // waits for a fetch, a render or a measurement
  useEffect(() => {
    if (nav !== 'mushaf' || view === null) {
      setGhostPrev(null);
      setGhostNext(null);
      return;
    }
    let alive = true;
    const wanted = [page - 1, page + 1].filter((n) => n >= 1 && n <= pageCount);
    const load = (): void => {
      Promise.all(
        wanted.map((n) => {
          const cached = viewCache.current.get(n);
          if (cached !== undefined) return Promise.resolve(cached);
          return fetchPage(n)
            .then((next) => {
              viewCache.current.set(n, next);
              return next;
            })
            .catch(() => null);
        }),
      )
        .then((views) => {
          if (!alive) return;
          const at = (n: number): PageView | null => {
            const index = wanted.indexOf(n);
            const found = index >= 0 ? views[index] : null;
            return found ?? null;
          };
          const prevView = at(page - 1);
          const nextView = at(page + 1);
          setGhostPrev(prevView === null ? null : { page: page - 1, view: prevView });
          setGhostNext(nextView === null ? null : { page: page + 1, view: nextView });
        })
        .catch(() => undefined);
    };
    // the new neighbours are built after the turn has landed: rebuilding three pages
    // inside the same frame as the commit is what made the next swipe feel late
    const later = window.setTimeout(() => {
      idle = window.requestIdleCallback?.(load, { timeout: 600 }) ?? window.setTimeout(load, 80);
    }, 320);
    let idle: number | undefined;
    return () => {
      alive = false;
      window.clearTimeout(later);
      if (idle !== undefined) {
        window.cancelIdleCallback?.(idle);
        window.clearTimeout(idle);
      }
    };
  }, [nav, view, page, pageCount, turnStyle]);

  // a covered layer may not be rasterised yet: nudge it into view for two frames
  // while the reader is idle, so the first finger drag already has bitmaps
  useEffect(() => {
    if (nav !== 'mushaf' || turnStyle !== 'slide') return;
    const warm = window.setTimeout(() => {
      if (dragRef.current !== null) return;
      const nodes = [prevLayerRef.current, nextLayerRef.current].filter((n): n is HTMLDivElement => n !== null);
      for (const node of nodes) {
        node.style.transition = 'none';
        node.style.transform = 'translate3d(-1px,0,0)';
      }
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          if (dragRef.current !== null) return;
          for (const node of nodes) node.style.transform = '';
        });
      });
    }, 260);
    return () => window.clearTimeout(warm);
  }, [nav, ghostPrev, ghostNext, turnStyle]);

  // the release: the two layers glide to their resting places, still without repainting
  useLayoutEffect(() => {
    const pageNode = pageElRef.current;
    if (anim === null) {
      resetLayers();
      return;
    }
    const layer = anim.dir > 0 ? nextLayerRef.current : prevLayerRef.current;
    const glide = 'transform 170ms cubic-bezier(.22,.61,.36,1)';
    if (pageNode !== null) {
      pageNode.style.transition = glide;
      pageNode.style.transform = `translate3d(${anim.phase === 'settle' ? anim.dir * pageWidth() : 0}px,0,0)`;
    }
    if (layer !== null) {
      layer.style.transition = glide;
      layer.style.transform = `translate3d(${anim.phase === 'settle' ? 0 : -anim.dir * pageWidth()}px,0,0)`;
    }
  }, [anim]);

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
  const useLines = (() => {
    try {
      return new URLSearchParams(window.location.search).get('lines') !== '0';
    } catch {
      return true;
    }
  })();

  /** a tap on a word opens that ayah's tafsir, the same as a tap on the ayah in the flow */
  function pickVerse(verseKey: string): void {
    const [, surahText, ayahText] = verseKey.split(':');
    const surahNumber = Number(surahText);
    const ayahNumber = Number(ayahText);
    if (!Number.isFinite(surahNumber) || !Number.isFinite(ayahNumber)) return;
    setAudioSurah(surahNumber);
    reader.selectAyah(ayahNumber);
    setShowTafsir(true);
  }

  const SCREEN_TITLES: Record<string, string> = {
    index: 'القرآن الكريم',
    search: 'بحث',
    bookmarks: 'المرجعيات',
    prayer: 'الصلاة',
    settings: 'الإعدادات',
  };
  const screenTitle = SCREEN_TITLES[nav] ?? 'المصحف';
  const hijriDate = (() => {
    try {
      return new Intl.DateTimeFormat('ar-EG-u-ca-islamic-umalqura', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date());
    } catch {
      return '';
    }
  })();

  const titleText = `سورة ${blocks[0]?.surah.name ?? ''}، الجزء ${arabicNumber(view?.juz ?? 1)}`;

  // the print opens a surah with its band across the first lines of the page
  const firstBlock = blocks[0];
  const pageHead =
    firstBlock !== undefined && firstBlock.ayahs[0]?.number === 1 ? (
      <>
        <SurahBand
          name={firstBlock.surah.name}
          revelation={firstBlock.surah.revelation}
          ayahCount={firstBlock.surah.ayahCount}
        />
        {firstBlock.surah.number !== 9 && basmala !== '' && <p className="pline__basmala">{basmala}</p>}
      </>
    ) : undefined;

  function renderBody(v: PageView, prefix: string, live: boolean) {
    const b = v.blocks;
    const starts = v.page === 1 || b[0]?.ayahs[0]?.number === 1;
    return (
      <>
        {starts && b[0] !== undefined && (
          <header className="page__head">
            <SurahBand
              name={b[0].surah.name}
              revelation={b[0].surah.revelation}
              ayahCount={b[0].surah.ayahCount}
            />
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
          {ghostPrev !== null && (
            <div className="rtext__layer rtext__layer--prev" ref={prevLayerRef} aria-hidden="true">
              <article className="page">{useLines ? <PageLines page={ghostPrev.view.page} onPick={() => undefined} /> : renderBody(ghostPrev.view, 'ghost-prev-', false)}</article>
            </div>
          )}
          {ghostNext !== null && (
            <div className="rtext__layer rtext__layer--next" ref={nextLayerRef} aria-hidden="true">
              <article className="page">{useLines ? <PageLines page={ghostNext.view.page} onPick={() => undefined} /> : renderBody(ghostNext.view, 'ghost-next-', false)}</article>
            </div>
          )}
          <article
            className={`page${animateIn ? ' page--enter' : ''}`}
            aria-label="نص الصفحة"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            ref={pageElRef}
          >
            {view === null && <p className="page__loading">جارٍ تحضير الصفحة…</p>}
            {view !== null &&
              (useLines ? (
                <PageLines page={view.page} onPick={pickVerse} head={pageHead} />
              ) : (
                renderBody(view, 'ayah-', true)
              ))}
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
        <span className="topbar__date">{hijriDate}</span>
        <h1 className="brand__name">{screenTitle}</h1>
        {nav === 'index' ? (
          <span className="topbar__spacer" aria-hidden="true" />
        ) : (
          <button type="button" className="rbar__btn topbar__back" onClick={() => setNav('index')} aria-label="رجوع">
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}

        <nav className="nav" aria-label="التنقل">
          <button
            type="button"
            className={`nav__item${nav === 'index' ? ' is-on' : ''}`}
            aria-current={nav === 'index' ? 'page' : undefined}
            onClick={() => setNav('index')}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 11.2 12 4.5l8 6.7V20h-5.6v-5.1H9.6V20H4z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
            </svg>
            الرئيسية
          </button>
          <button
            type="button"
            className={`nav__item${nav === 'search' ? ' is-on' : ''}`}
            aria-current={nav === 'search' ? 'page' : undefined}
            onClick={() => setNav('search')}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="10.6" cy="10.6" r="5.9" fill="none" stroke="currentColor" strokeWidth="1.8" />
              <path d="M15.1 15.1 20 20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            بحث
          </button>
          <button
            type="button"
            className={`nav__item${nav === 'bookmarks' ? ' is-on' : ''}`}
            aria-current={nav === 'bookmarks' ? 'page' : undefined}
            onClick={() => setNav('bookmarks')}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6.6 4h10.8v16L12 16.2 6.6 20z" fill="currentColor" />
            </svg>
            المرجعيات
          </button>
          <button
            type="button"
            className={`nav__item${nav === 'settings' ? ' is-on' : ''}`}
            aria-current={nav === 'settings' ? 'page' : undefined}
            onClick={() => setNav('settings')}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
              <path d="M12 3.4v2.2M12 18.4v2.2M4.8 12H2.6M21.4 12h-2.2M6.9 6.9 5.3 5.3M18.7 18.7l-1.6-1.6M17.1 6.9l1.6-1.6M5.3 18.7l1.6-1.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              <circle cx="12" cy="12" r="7.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
            </svg>
            الإعدادات
          </button>
        </nav>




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
          onNav={(next) => setNav(next)}
        />
      )}

    </div>
  );
}
