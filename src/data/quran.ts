import recitersRaw from './reciters.json';
import { loadChunk, loadMeta } from './chunks';
import type {
  Ayah,
  AyahTiming,
  Recitation,
  SearchHit,
  SurahEntry,
  SurahMeta,
  SurahText,
  Tafsir,
  TafsirEdition,
  Word,
  WordGloss,
  WordTiming,
} from './types';

/**
 * Two sources, both free and keyless, both CORS-open:
 *
 *  - api.mp3quran.net/v4  — the Uthmani text word by word, the recitation files,
 *    and the ayah and word timings that let the page follow the reciter.
 *  - api.alquran.cloud    — the tafsir editions, which mp3quran only publishes as
 *    audio. Its edition name is shown on screen with every tafsir.
 *
 * Nothing here rewrites the text: every string is stored exactly as returned.
 */
const MP3 = 'https://api.mp3quran.net/v4';
const AQ = 'https://api.alquran.cloud/v1';

export interface ReciterOption {
  code: string;
  riwayah: string;
  name: string;
  style: string;
}

/** Reciters whose full recitation and ayah timings the catalogue publishes (Hafs an Asim). */
export const RECITERS = recitersRaw as unknown as ReciterOption[];

const RECITER_KEY = 'quran.reciter';

function initialReciter(): ReciterOption {
  try {
    const stored = window.localStorage.getItem(RECITER_KEY);
    const hit = RECITERS.find((item) => item.code === stored);
    if (hit !== undefined) return hit;
  } catch {
    // storage blocked
  }
  return RECITERS[0] as ReciterOption;
}

/** The reciter in use. Replaced through setReciter so every request follows the choice. */
export const RECITER: ReciterOption = { ...initialReciter() };

export function setReciter(code: string): void {
  const hit = RECITERS.find((item) => item.code === code);
  if (hit === undefined) return;
  Object.assign(RECITER, hit);
  try {
    window.localStorage.setItem(RECITER_KEY, code);
  } catch {
    // storage blocked
  }
}

export function styleLabel(style: string): string {
  return style === 'mujawwad' ? 'مجوّد' : 'مرتل';
}

export const TAFSIR_EDITIONS: TafsirEdition[] = [
  { id: 'ar.muyassar', label: 'الميسر' },
  { id: 'ar.jalalayn', label: 'الجلالين' },
  { id: 'ar.qurtubi', label: 'القرطبي' },
  { id: 'ar.waseet', label: 'الوسيط' },
  { id: 'ar.baghawi', label: 'البغوي' },
];

export const DEFAULT_TAFSIR = 'ar.muyassar';

const memory = new Map<string, unknown>();

function cacheKey(url: string): string {
  return `quran.v1:${url}`;
}

function readStorage(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? undefined : (JSON.parse(raw) as unknown);
  } catch {
    return undefined;
  }
}

function writeStorage(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage can be full or blocked; the in-memory copy still serves this session
  }
}

async function getJson<T>(url: string): Promise<T> {
  const hit = memory.get(url);
  if (hit !== undefined) return hit as T;
  const stored = readStorage(cacheKey(url));
  if (stored !== undefined) {
    memory.set(url, stored);
    return stored as T;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      // the catalogue answers in English when the browser asks in English
      headers: { Accept: 'application/json', 'Accept-Language': 'ar' },
    });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    const body = (await response.json()) as T;
    memory.set(url, body);
    writeStorage(cacheKey(url), body);
    return body;
  } finally {
    clearTimeout(timer);
  }
}

type SurahResponse = {
  data: {
    number: number;
    name: string;
    ayah_count: number;
    revelation: 'makki' | 'madani';
    juzs: { start: number; end: number };
  };
};

type RecitationResponse = {
  data: { duration_ms: number; files: { original: { url: string | null } } };
};

type AyahTimingResponse = { data: { ayahs: [number, number, number][] } };
type WordTimingResponse = { data: { words: [number, number, number, number, number][] } };

type TafsirResponse = {
  data: {
    edition: { identifier: string; name: string };
    ayahs: { numberInSurah: number; text: string }[];
  };
};

type WordsResponse = {
  data: {
    words: { position: number; arabic: string; translation: string; transliteration: { text: string } }[];
  };
};

export async function fetchSurahMeta(surah: number): Promise<SurahMeta> {
  const body = await getJson<SurahResponse>(`${MP3}/surahs/${surah}`);
  return {
    number: body.data.number,
    name: body.data.name,
    ayahCount: body.data.ayah_count,
    revelation: body.data.revelation,
    juzStart: body.data.juzs.start,
    juzEnd: body.data.juzs.end,
  };
}

export async function fetchSurahText(surah: number): Promise<SurahText> {
  const meta = await loadMeta();
  const entry = meta.surahs.find((item) => item.n === surah);
  if (entry === undefined) throw new Error('السورة غير موجودة في النسخة المحفوظة');
  const words = await loadChunk<string[][]>('s', surah);
  const ayahs: Ayah[] = words.map((list, index) => ({
    number: index + 1,
    words: list.map((uthmani, wordIndex): Word => ({ index: wordIndex + 1, uthmani, plain: uthmani, id: 0 })),
  }));
  return {
    meta: {
      number: entry.n,
      name: entry.name,
      ayahCount: entry.count,
      revelation: entry.rev,
      juzStart: 0,
      juzEnd: 0,
    },
    ayahs,
    edition: meta.edition,
    counting: meta.counting,
  };
}

export async function fetchRecitation(surah: number): Promise<Recitation> {
  const body = await getJson<RecitationResponse>(
    `${MP3}/recitations/${RECITER.code}/${RECITER.riwayah}/surahs/${surah}`,
  );
  const url = body.data.files.original.url;
  if (url === null) throw new Error('no audio file for this surah');
  return { audioUrl: url, durationMs: body.data.duration_ms };
}

export async function fetchAyahTimings(surah: number): Promise<AyahTiming[]> {
  const body = await getJson<AyahTimingResponse>(
    `${MP3}/recitations/${RECITER.code}/${RECITER.riwayah}/surahs/${surah}/ayah-timings`,
  );
  return body.data.ayahs.map(([, start, end], i) => ({ ayah: i + 1, start, end }));
}

export async function fetchWordTimings(surah: number): Promise<WordTiming[]> {
  const body = await getJson<WordTimingResponse>(
    `${MP3}/recitations/${RECITER.code}/${RECITER.riwayah}/surahs/${surah}/word-timings`,
  );
  return body.data.words.map(([ayah, word, start, end]) => ({ ayah, word, start, end }));
}

export async function fetchTafsir(surah: number, editionId: string): Promise<Tafsir> {
  // the bundled edition is the one that works with no network
  if (editionId === DEFAULT_TAFSIR) {
    const meta = await loadMeta();
    const texts = await loadChunk<string[]>('t', surah);
    return {
      editionId,
      sourceName: meta.tafsirSource,
      ayahs: texts.map((text, index) => ({ ayah: index + 1, text })),
    };
  }
  const body = await getJson<TafsirResponse>(`${AQ}/surah/${surah}/${editionId}`);
  return {
    editionId,
    sourceName: body.data.edition.name,
    ayahs: body.data.ayahs.map((ayah) => ({ ayah: ayah.numberInSurah, text: ayah.text })),
  };
}

/**
 * Word glosses come from ummahapi, which publishes them in English. They are
 * labelled as English on screen rather than translated by us.
 */
export async function fetchWordGlosses(surah: number, ayah: number): Promise<WordGloss[]> {
  const body = await getJson<WordsResponse>(`https://ummahapi.com/api/quran/words/${surah}/${ayah}`);
  return body.data.words.map((word) => ({
    position: word.position,
    arabic: word.arabic,
    gloss: word.translation,
    transliteration: word.transliteration.text,
  }));
}

/* ------------------------------------------------------------------ *
 * The index of surahs, and search across the whole mushaf.
 *
 * Both read the text as published. Search never touches what is shown:
 * it runs over a diacritic-free copy held in memory, and every hit still
 * carries the Uthmani string for display.
 * ------------------------------------------------------------------ */

export async function fetchSurahList(): Promise<SurahEntry[]> {
  const meta = await loadMeta();
  return meta.surahs.map((entry) => ({
    number: entry.n,
    name: entry.name,
    ayahCount: entry.count,
    revelation: entry.rev,
    juzStart: 0,
    firstPage: entry.first,
  }));
}

export interface PageBlock {
  surah: SurahEntry;
  ayahs: Ayah[];
}

export interface PageView {
  page: number;
  blocks: PageBlock[];
  juz: number;
}

export async function fetchPageCount(): Promise<number> {
  const meta = await loadMeta();
  return meta.pageCount;
}

/** One mushaf page: the ayat printed on it, grouped by surah. */
export async function fetchPage(page: number): Promise<PageView> {
  const meta = await loadMeta();
  const groups = meta.pages[String(page)] ?? [];
  const blocks: PageBlock[] = [];
  for (const [surahNumber, from, to] of groups) {
    const entry = meta.surahs.find((item) => item.n === surahNumber);
    if (entry === undefined) continue;
    const [texts, marked] = await Promise.all([
      loadChunk<string[][]>('s', surahNumber),
      loadChunk<string[]>('j', surahNumber),
    ]);
    const ayahs: Ayah[] = [];
    for (let number = from; number <= to; number += 1) {
      const words = texts[number - 1] ?? [];
      ayahs.push({
        number,
        tajweed: marked[number - 1],
        words: words.map((uthmani, index): Word => ({ index: index + 1, uthmani, plain: uthmani, id: 0 })),
      });
    }
    blocks.push({
      surah: {
        number: entry.n,
        name: entry.name,
        ayahCount: entry.count,
        revelation: entry.rev,
        juzStart: 0,
        firstPage: entry.first,
      },
      ayahs,
    });
  }
  return { page, blocks, juz: meta.pageJuz[page - 1] ?? 1 };
}

interface IndexedHit extends SearchHit {
  norm: string;
}

let indexPromise: Promise<IndexedHit[]> | null = null;

/** Letters that carry no meaning for a search: harakat, maddah, tatweel, waqf marks. */
const MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

/** The same letters written different ways must find each other. */
export function normalizeArabic(input: string): string {
  return input
    .replace(MARKS, '')
    .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0626/g, '\u064A')
    .replace(/\u0624/g, '\u0648')
    .replace(/\u0629/g, '\u0647')
    // the Uthmani text writes a long a as a small alef over the letter, and
    // people type it as a full alef, so neither side keeps its alefs
    .replace(/\u0627/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function loadQuranIndex(): Promise<IndexedHit[]> {
  if (indexPromise !== null) return indexPromise;
  indexPromise = (async () => {
    const meta = await loadMeta();
    const hits: IndexedHit[] = [];
    // the text files load in small batches, only when someone searches
    for (let start = 0; start < meta.surahs.length; start += 12) {
      const batch = meta.surahs.slice(start, start + 12);
      const loaded = await Promise.all(batch.map((entry) => loadChunk<string[][]>('s', entry.n)));
      batch.forEach((entry, position) => {
        const ayahs = loaded[position] ?? [];
        const pagesOf = pageOfAyahs(meta.pages, entry.n);
        ayahs.forEach((words, index) => {
          const text = words.join(' ');
          hits.push({
            surah: entry.n,
            surahName: entry.name,
            ayah: index + 1,
            page: pagesOf[index] ?? 1,
            text,
            norm: normalizeArabic(text),
          });
        });
      });
    }
    return hits;
  })();
  indexPromise.catch(() => {
    indexPromise = null;
  });
  return indexPromise;
}

function pageOfAyahs(pages: Record<string, [number, number, number][]>, surah: number): number[] {
  const out: number[] = [];
  for (const [page, groups] of Object.entries(pages)) {
    for (const [n, from, to] of groups) {
      if (n !== surah) continue;
      for (let ayah = from; ayah <= to; ayah += 1) out[ayah - 1] = Number(page);
    }
  }
  return out;
}

export interface SearchResult {
  total: number;
  hits: SearchHit[];
}

export async function searchQuran(query: string, limit = 40): Promise<SearchResult> {
  const needle = normalizeArabic(query);
  if (needle.length < 2) return { total: 0, hits: [] };
  const index = await loadQuranIndex();
  const found: IndexedHit[] = [];
  for (const hit of index) {
    if (hit.norm.includes(needle)) found.push(hit);
  }
  return {
    total: found.length,
    hits: found.slice(0, limit).map(({ norm: _norm, ...hit }) => hit),
  };
}

export async function fetchTajweedSource(): Promise<string> {
  return (await loadMeta()).tajweedSource;
}

export async function fetchJuzStarts(): Promise<{ juz: number; surah: number; ayah: number; page: number }[]> {
  return (await loadMeta()).juzStarts;
}

export async function fetchPageJuz(): Promise<number[]> {
  return (await loadMeta()).pageJuz;
}
