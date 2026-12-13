/**
 * Recitation saved on the device. The mushaf text and the Muyassar tafsir ship
 * inside the app; a surah's audio and its timings are the only things that need
 * the network, so a downloaded surah is a surah that plays with no connection.
 */
import type { AyahTiming, WordTiming } from '../data/types';

export interface StoredSurah {
  key: string;
  surah: number;
  reciter: string;
  blob: Blob;
  bytes: number;
  durationMs: number;
  ayahTimings: AyahTiming[];
  wordTimings: WordTiming[];
  at: number;
}

export interface StoredSummary {
  surah: number;
  bytes: number;
  at: number;
}

const DB_NAME = 'quran-audio';
const STORE = 'surahs';
const VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise !== null) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'key' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('تعذّر فتح مخزن الصوت'));
  });
  return dbPromise;
}

function keyOf(reciter: string, surah: number): string {
  return `${reciter}:${surah}`;
}

export async function putSurah(record: Omit<StoredSurah, 'key'>): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put({ ...record, key: keyOf(record.reciter, record.surah) });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('تعذّر حفظ التلاوة'));
  });
}

export async function getSurah(surah: number, reciter: string): Promise<StoredSurah | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const request = tx.objectStore(STORE).get(keyOf(reciter, surah));
    request.onsuccess = () => resolve((request.result as StoredSurah | undefined) ?? null);
    request.onerror = () => reject(request.error ?? new Error('تعذّر قراءة التلاوة'));
  });
}

export async function deleteSurah(surah: number, reciter: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(keyOf(reciter, surah));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('تعذّر حذف التلاوة'));
  });
}

export async function listSurahs(reciter: string): Promise<StoredSummary[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const request = tx.objectStore(STORE).getAll();
    request.onsuccess = () => {
      const rows = (request.result as StoredSurah[])
        .filter((row) => row.reciter === reciter)
        .map((row) => ({ surah: row.surah, bytes: row.bytes, at: row.at }))
        .sort((a, b) => a.surah - b.surah);
      resolve(rows);
    };
    request.onerror = () => reject(request.error ?? new Error('تعذّر قراءة قائمة التلاوات'));
  });
}
