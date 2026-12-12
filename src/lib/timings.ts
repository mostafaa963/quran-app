import type { AyahTiming, WordTiming } from '../data/types';

/** The ayah whose window contains `ms`, or the nearest one either side. */
export function ayahAt(timings: AyahTiming[], ms: number): number | null {
  if (timings.length === 0) return null;
  let candidate: number | null = null;
  for (const timing of timings) {
    if (ms >= timing.start && ms < timing.end) return timing.ayah;
    if (ms >= timing.end) candidate = timing.ayah;
  }
  return candidate ?? timings[0]?.ayah ?? null;
}

/** The word inside `ayah` that is being recited at `ms`. */
export function wordAt(wordTimings: WordTiming[], ayah: number, ms: number): number | null {
  const forAyah = wordTimings.filter((entry) => entry.ayah === ayah);
  if (forAyah.length === 0) return null;
  let candidate: number | null = null;
  for (const entry of forAyah) {
    if (ms >= entry.start && ms < entry.end) return entry.word;
    if (ms >= entry.end) candidate = entry.word;
  }
  return candidate ?? forAyah[0]?.word ?? null;
}

export function ayahStart(timings: AyahTiming[], ayah: number): number {
  return timings.find((timing) => timing.ayah === ayah)?.start ?? 0;
}

export function wordWindow(wordTimings: WordTiming[], ayah: number, word: number): { start: number; end: number } | null {
  const hit = wordTimings.find((entry) => entry.ayah === ayah && entry.word === word);
  return hit === null || hit === undefined ? null : { start: hit.start, end: hit.end };
}

export function clampAyah(ayah: number, total: number): number {
  if (Number.isNaN(ayah)) return 1;
  return Math.min(Math.max(1, Math.trunc(ayah)), Math.max(1, total));
}

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

/** Mushaf convention: ayah numbers are set in Arabic-Indic digits. */
export function arabicNumber(value: number): string {
  return String(value)
    .split('')
    .map((char) => ARABIC_DIGITS[Number(char)] ?? char)
    .join('');
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${arabicNumber(minutes)}:${String(seconds).padStart(2, '0').replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)] ?? d)}`;
}

/** Progress through the surah, 0..1, from the audio clock. */
export function progressOf(ms: number, durationMs: number): number {
  if (durationMs <= 0) return 0;
  return Math.min(1, Math.max(0, ms / durationMs));
}
