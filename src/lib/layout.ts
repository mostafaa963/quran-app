/**
 * The printed page. Every word of the mushaf carries the number of the line it sits
 * on, so a page can be drawn as the fifteen lines of the print instead of as flowing
 * text: the page then fills the screen top to bottom, the way the paper does.
 */
export interface LayoutWord {
  /** the word as printed, diacritics included */
  t: string;
  /** "word" or "end" (the ayah number rosette) */
  k: 'word' | 'end';
  /** verse key, e.g. 3:1 */
  s: string;
}

export interface LayoutLine {
  line: number;
  words: LayoutWord[];
}

export const LINES_PER_PAGE = 15;

const memory = new Map<number, LayoutLine[]>();

export async function fetchLayout(page: number): Promise<LayoutLine[]> {
  const hit = memory.get(page);
  if (hit !== undefined) return hit;
  const url = `layout/p${String(page).padStart(3, '0')}.json`;
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`layout ${page}: ${response.status}`);
  const lines = (await response.json()) as LayoutLine[];
  memory.set(page, lines);
  return lines;
}
