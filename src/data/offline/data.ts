/**
 * The offline bundle, built once by build-offline.py:
 *
 *  - mushaf.json  — the Uthmani text word by word, exactly as the edition
 *    publishes it, in the same tokenisation the recitation timings use.
 *  - tafsir-muyassar.json — one tafsir edition, as published, with its name.
 *
 * Both are imported as modules rather than fetched, so the app reads them
 * from inside the APK with no network and no file:// CORS problem.
 */
import mushafRaw from './mushaf.json';
import tafsirRaw from './tafsir-muyassar.json';
import tajweedRaw from './tajweed.json';

export interface OfflineSurah {
  n: number;
  name: string;
  rev: 'makki' | 'madani';
  /** One entry per ayah, each a list of words. */
  ayahs: string[][];
  /** The mushaf page of each ayah, parallel to ayahs. */
  pages?: number[];
}

export interface MushafBundle {
  edition: string;
  counting: string;
  surahs: OfflineSurah[];
  pageCount?: number;
}

export interface TafsirBundle {
  sourceName: string;
  bySurah: Record<string, string[]>;
}

export const mushaf = mushafRaw as unknown as MushafBundle;
export const tafsir = tafsirRaw as unknown as TafsirBundle;

export interface TajweedBundle {
  sourceName: string;
  identifier: string;
  /** Each ayah as the tajweed edition publishes it, rule marks included. */
  bySurah: Record<string, string[]>;
  /** The juz each mushaf page belongs to, page 1 first. */
  pageJuz: number[];
  juzStarts: { juz: number; surah: number; ayah: number; page: number }[];
}

export const tajweed = tajweedRaw as unknown as TajweedBundle;
