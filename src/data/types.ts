export interface Word {
  index: number;
  /** Exactly as the edition publishes it, diacritics included. */
  uthmani: string;
  /** The same word in plain imla'i spelling, for reading aid only. */
  plain: string;
  id: number;
}

export interface Ayah {
  number: number;
  words: Word[];
  /** The same ayah in the tajweed edition, rule marks included. */
  tajweed?: string;
}

export interface SurahMeta {
  number: number;
  name: string;
  ayahCount: number;
  revelation: 'makki' | 'madani';
  juzStart: number;
  juzEnd: number;
}

export interface SurahText {
  meta: SurahMeta;
  ayahs: Ayah[];
  edition: string;
  counting: string;
}

export interface AyahTiming {
  ayah: number;
  start: number;
  end: number;
}

export interface WordTiming {
  ayah: number;
  word: number;
  start: number;
  end: number;
}

export interface Recitation {
  audioUrl: string;
  durationMs: number;
}

export interface TafsirEdition {
  id: string;
  label: string;
}

export interface TafsirAyah {
  ayah: number;
  text: string;
}

export interface Tafsir {
  editionId: string;
  /** The edition name exactly as the publisher returns it. */
  sourceName: string;
  ayahs: TafsirAyah[];
}

export interface WordGloss {
  position: number;
  arabic: string;
  gloss: string;
  transliteration: string;
}

export interface SurahEntry {
  number: number;
  /** The mushaf page the surah opens on. */
  firstPage: number;
  /** As the catalogue publishes it, diacritics included. */
  name: string;
  ayahCount: number;
  revelation: 'makki' | 'madani';
  juzStart: number;
}

export interface SearchHit {
  surah: number;
  page: number;
  surahName: string;
  ayah: number;
  /** The ayah exactly as the Uthmani edition publishes it. */
  text: string;
}
