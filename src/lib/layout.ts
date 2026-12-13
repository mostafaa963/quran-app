/**
 * The printed page. Every word of the mushaf carries the number of the line it sits
 * on, so a page can be drawn as the fifteen lines of the print instead of as flowing
 * text: the page then fills the screen top to bottom, the way the paper does.
 *
 * The layout ships as a script per page, the same way the text does, so it loads from
 * the device with no network and no fetch (a WebView on file:// cannot fetch files).
 */
export interface LayoutWord {
  /** the word as printed, diacritics included */
  t: string;
  /** the same word as the print's own page font draws it (glyph codes) */
  c: string;
  /** "word", or "end" for the ayah number rosette */
  k: 'word' | 'end';
  /** verse key, e.g. 3:1 */
  s: string;
}

export interface LayoutLine {
  line: number;
  words: LayoutWord[];
}

export const LINES_PER_PAGE = 15;

declare global {
  interface Window {
    __ql?: Record<number, LayoutLine[]>;
  }
}

const loading = new Map<number, Promise<void>>();

function loadScript(page: number): Promise<void> {
  const hit = loading.get(page);
  if (hit !== undefined) return hit;
  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `./layout/p${String(page).padStart(3, '0')}.js`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading.delete(page);
      reject(new Error(`تعذّر تحميل صفحة ${page}`));
    };
    document.head.appendChild(script);
  });
  loading.set(page, promise);
  return promise;
}

export async function fetchLayout(page: number): Promise<LayoutLine[]> {
  const hit = window.__ql?.[page];
  if (hit !== undefined) return hit;
  await loadScript(page);
  const lines = window.__ql?.[page];
  if (lines === undefined) throw new Error(`تخطيط الصفحة ${page} غير موجود`);
  return lines;
}
