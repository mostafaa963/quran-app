import { describe, expect, it } from 'vitest';
import { ayahAt, arabicNumber, clampAyah, formatClock, progressOf, wordAt, wordWindow } from './timings';
import type { AyahTiming, WordTiming } from '../data/types';

const ayahs: AyahTiming[] = [
  { ayah: 1, start: 0, end: 4265 },
  { ayah: 2, start: 7465, end: 15304 },
  { ayah: 3, start: 15708, end: 26584 },
];

const words: WordTiming[] = [
  { ayah: 1, word: 1, start: 0, end: 800 },
  { ayah: 1, word: 2, start: 800, end: 1500 },
  { ayah: 2, word: 1, start: 7465, end: 8300 },
];

describe('ayahAt', () => {
  it('finds the ayah inside its window', () => {
    expect(ayahAt(ayahs, 1000)).toBe(1);
    expect(ayahAt(ayahs, 8000)).toBe(2);
    expect(ayahAt(ayahs, 20000)).toBe(3);
  });

  it('holds the previous ayah through a gap between windows', () => {
    expect(ayahAt(ayahs, 5000)).toBe(1);
  });

  it('returns null when there are no timings', () => {
    expect(ayahAt([], 1000)).toBeNull();
  });
});

describe('wordAt', () => {
  it('finds the word inside its window', () => {
    expect(wordAt(words, 1, 100)).toBe(1);
    expect(wordAt(words, 1, 900)).toBe(2);
  });

  it('keeps the last word while the ayah finishes', () => {
    expect(wordAt(words, 1, 4000)).toBe(2);
  });

  it('returns null for an ayah with no word timings', () => {
    expect(wordAt(words, 9, 100)).toBeNull();
  });
});

describe('wordWindow', () => {
  it('returns the window of a known word', () => {
    expect(wordWindow(words, 2, 1)).toEqual({ start: 7465, end: 8300 });
  });

  it('returns null for an unknown word', () => {
    expect(wordWindow(words, 2, 7)).toBeNull();
  });
});

describe('clampAyah', () => {
  it('keeps the ayah inside the surah', () => {
    expect(clampAyah(0, 30)).toBe(1);
    expect(clampAyah(31, 30)).toBe(30);
    expect(clampAyah(7, 30)).toBe(7);
  });
});

describe('arabicNumber', () => {
  it('renders ayah numbers in Arabic-Indic digits', () => {
    expect(arabicNumber(1)).toBe('١');
    expect(arabicNumber(30)).toBe('٣٠');
    expect(arabicNumber(114)).toBe('١١٤');
  });
});

describe('formatClock', () => {
  it('formats milliseconds as minutes and seconds', () => {
    expect(formatClock(0)).toBe('٠:٠٠');
    expect(formatClock(65000)).toBe('١:٠٥');
    expect(formatClock(383000)).toBe('٦:٢٣');
  });
});

describe('progressOf', () => {
  it('clamps to the surah length', () => {
    expect(progressOf(-50, 1000)).toBe(0);
    expect(progressOf(500, 1000)).toBe(0.5);
    expect(progressOf(5000, 1000)).toBe(1);
    expect(progressOf(500, 0)).toBe(0);
  });
});
