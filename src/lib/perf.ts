/**
 * The app measures its own frame times, so a report from the phone is real data
 * instead of a guess made on a desktop browser.
 */
const gaps: number[] = [];
const LIMIT = 180;
let watching = false;

export function watchFrames(): void {
  if (watching || typeof window.requestAnimationFrame !== 'function') return;
  watching = true;
  let last = performance.now();
  const tick = (now: number): void => {
    const gap = now - last;
    last = now;
    if (gap > 0 && gap < 2000) {
      gaps.push(gap);
      if (gaps.length > LIMIT) gaps.shift();
    }
    window.requestAnimationFrame(tick);
  };
  window.requestAnimationFrame(tick);
}

export type FrameStats = { n: number; p50: number; p95: number; worst: number; fps: number };

export function frameStats(): FrameStats {
  const list = [...gaps].sort((a, b) => a - b);
  const at = (q: number): number => Math.round(list[Math.min(list.length - 1, Math.max(0, Math.floor(list.length * q)))] ?? 0);
  const p50 = at(0.5);
  return { n: list.length, p50, p95: at(0.95), worst: Math.round(list[list.length - 1] ?? 0), fps: p50 > 0 ? Math.round(1000 / p50) : 0 };
}
