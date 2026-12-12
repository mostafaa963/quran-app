/**
 * The mushaf ships as small script files next to the app (public/data), one
 * per surah and kind, loaded when a page needs them. The first screen only
 * needs meta.js; nothing here touches the network when the files are local.
 */
export interface Meta {
  edition: string;
  counting: string;
  pageCount: number;
  surahs: { n: number; name: string; rev: 'makki' | 'madani'; count: number; first: number }[];
  /** page -> [surah, first ayah, last ayah] groups printed on it */
  pages: Record<string, [number, number, number][]>;
  pageJuz: number[];
  juzStarts: { juz: number; surah: number; ayah: number; page: number }[];
  tajweedSource: string;
  tafsirSource: string;
}

declare global {
  interface Window {
    __qd?: Record<string, unknown>;
    __qmeta?: Meta;
  }
}

const loading = new Map<string, Promise<void>>();

function loadScript(file: string): Promise<void> {
  const hit = loading.get(file);
  if (hit !== undefined) return hit;
  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `./data/${file}.js`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading.delete(file);
      reject(new Error(`تعذّر تحميل ملف ${file}`));
    };
    document.head.appendChild(script);
  });
  loading.set(file, promise);
  return promise;
}

export async function loadMeta(): Promise<Meta> {
  if (window.__qmeta === undefined) await loadScript('meta');
  const meta = window.__qmeta;
  if (meta === undefined) throw new Error('فهرس المصحف غير موجود');
  return meta;
}

/** kind: s = Uthmani words, j = tajweed text, t = tafsir (Muyassar). */
export async function loadChunk<T>(kind: 's' | 'j' | 't', surah: number): Promise<T> {
  const key = `${kind}${surah}`;
  if (window.__qd?.[key] === undefined) await loadScript(key);
  const value = window.__qd?.[key];
  if (value === undefined) throw new Error(`ملف ${key} فاضي`);
  return value as T;
}
