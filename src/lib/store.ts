/** Small persisted lists the reader keeps on the device: last place, bookmarks, recent searches. */
export interface LastRead {
  page: number;
  surah: string;
  juz: number;
  at: number;
}

export interface Bookmark {
  page: number;
  surah: string;
  juz: number;
  at: number;
}

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage blocked: the session still works
  }
}

export const KEYS = {
  last: 'quran.last',
  bookmarks: 'quran.bookmarks',
  recent: 'quran.recent',
  scale: 'quran.scale',
  helpSeen: 'quran.helpSeen',
  place: 'quran.place',
} as const;

/** "منذ ٣ ساعات" for the continue-reading row. */
export function since(at: number, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - at) / 60000));
  const digits = (n: number): string => n.toLocaleString('ar-EG');
  if (minutes < 2) return 'منذ لحظات';
  if (minutes < 60) return `منذ ${digits(minutes)} دقيقة`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours === 1 ? 'منذ ساعة' : `منذ ${digits(hours)} ساعات`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'أمس' : `منذ ${digits(days)} أيام`;
}
