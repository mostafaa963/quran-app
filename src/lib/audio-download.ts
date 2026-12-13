/**
 * One surah, downloaded: the mp3 plus the ayah and word timings, so the
 * highlight follows the recitation offline exactly as it does online.
 */
import { fetchAyahTimings, fetchRecitation, fetchWordTimings } from '../data/quran';
import { putSurah, type StoredSurah } from './audio-store';

export interface DownloadProgress {
  received: number;
  total: number;
}

export async function downloadSurah(
  surah: number,
  reciter: string,
  onProgress?: (progress: DownloadProgress) => void,
): Promise<StoredSurah> {
  const [recitation, ayahTimings, wordTimings] = await Promise.all([
    fetchRecitation(surah),
    fetchAyahTimings(surah),
    fetchWordTimings(surah).catch(() => []),
  ]);

  const response = await fetch(recitation.audioUrl);
  if (!response.ok) throw new Error(`تعذّر تنزيل التلاوة (${response.status})`);
  const total = Number(response.headers.get('content-length') ?? 0);

  let blob: Blob;
  const body = response.body;
  if (body === null || onProgress === undefined) {
    blob = await response.blob();
    onProgress?.({ received: blob.size, total: blob.size });
  } else {
    const reader = body.getReader();
    const parts: BlobPart[] = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value !== undefined) {
        parts.push(value);
        received += value.byteLength;
        onProgress({ received, total });
      }
    }
    blob = new Blob(parts, { type: 'audio/mpeg' });
  }

  const record = {
    surah,
    reciter,
    blob,
    bytes: blob.size,
    durationMs: recitation.durationMs,
    ayahTimings,
    wordTimings,
    at: Date.now(),
  };
  await putSurah(record);
  return { ...record, key: `${reciter}:${surah}` };
}
