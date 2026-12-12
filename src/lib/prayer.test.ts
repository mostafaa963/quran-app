import { describe, expect, it } from 'vitest';
import { CAIRO, formatHour, nextPrayer, prayerTimes, qiblaBearing } from './prayer';

const hm = (h: number): string => {
  const t = Math.round(h * 60);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

describe('prayer times', () => {
  it('Cairo, 12 December 2026, Egyptian method, UTC+2', () => {
    const t = prayerTimes({ year: 2026, month: 12, day: 12 }, CAIRO, 2);
    console.log(Object.entries(t).map(([k, v]) => `${k} ${hm(v)}`).join(' | '));
    expect(hm(t.dhuhr)).toMatch(/^11:4/);
    expect(t.fajr).toBeLessThan(t.sunrise);
    expect(t.maghrib).toBeLessThan(t.isha);
  });
  it('qibla from Cairo is about 136 degrees', () => {
    expect(Math.round(qiblaBearing(CAIRO))).toBeGreaterThan(134);
    expect(Math.round(qiblaBearing(CAIRO))).toBeLessThan(138);
  });
  it('next prayer wraps to tomorrow Fajr after Isha', () => {
    const t = prayerTimes({ year: 2026, month: 12, day: 12 }, CAIRO, 2);
    expect(nextPrayer(t, 23).name).toBe('fajr');
    expect(formatHour(13.5)).toContain('م');
  });
});
