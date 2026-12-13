import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_TAFSIR,
  fetchAyahTimings,
  fetchRecitation,
  fetchSurahText,
  fetchTafsir,
  fetchWordTimings,
} from '../data/quran';
import type { AyahTiming, Recitation, SurahText, Tafsir, WordTiming } from '../data/types';
import { ayahAt, ayahStart, clampAyah, wordAt } from '../lib/timings';
import { getSurah } from '../lib/audio-store';

const SELECTED_KEY = 'quran.ayah';
const EDITION_KEY = 'quran.tafsir';
const RATE_KEY = 'quran.rate';

export type LoadStatus = 'loading' | 'ready' | 'error';

export interface Reader {
  status: LoadStatus;
  error: string | null;
  surah: SurahText | null;
  recitation: Recitation | null;
  ayahTimings: AyahTiming[];
  wordTimings: WordTiming[];
  tafsir: Tafsir | null;
  tafsirStatus: LoadStatus;
  /** True when the recitation could not be reached: the text still reads. */
  audioOffline: boolean;
  editionId: string;
  playing: boolean;
  timeMs: number;
  durationMs: number;
  rate: number;
  repeat: boolean;
  activeAyah: number;
  activeWord: number | null;
  selectedAyah: number;
  selectAyah: (ayah: number) => void;
  toggle: () => void;
  playAyah: (ayah: number) => void;
  next: () => void;
  previous: () => void;
  setEdition: (editionId: string) => void;
  setRate: (rate: number) => void;
  toggleRepeat: () => void;
  seekRatio: (ratio: number) => void;
}

function readNumber(key: string, fallback: number): number {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw === null ? Number.NaN : Number(raw);
    return Number.isFinite(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function readString(key: string, fallback: string): string {
  try {
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: string | number): void {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // ignore: a blocked storage must not break reading
  }
}

export function useReader(surahNumber: number, reciterCode = ''): Reader {
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [surah, setSurah] = useState<SurahText | null>(null);
  const [recitation, setRecitation] = useState<Recitation | null>(null);
  const [ayahTimings, setAyahTimings] = useState<AyahTiming[]>([]);
  const [wordTimings, setWordTimings] = useState<WordTiming[]>([]);
  const [tafsir, setTafsir] = useState<Tafsir | null>(null);
  const [audioOffline, setAudioOffline] = useState(false);
  const [tafsirStatus, setTafsirStatus] = useState<LoadStatus>('loading');
  const [editionId, setEditionId] = useState<string>(() => readString(EDITION_KEY, DEFAULT_TAFSIR));
  const [playing, setPlaying] = useState(false);
  const [timeMs, setTimeMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [rate, setRateState] = useState<number>(() => readNumber(RATE_KEY, 1));
  const [repeat, setRepeat] = useState(false);
  const [selectedAyah, setSelectedAyah] = useState<number>(() => readNumber(SELECTED_KEY, 1));

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stopAtRef = useRef<number | null>(null);
  const repeatRef = useRef(false);
  const frameRef = useRef<number | null>(null);
  const ayahTimingsRef = useRef<AyahTiming[]>([]);

  repeatRef.current = repeat;
  ayahTimingsRef.current = ayahTimings;

  // ---- a new surah starts at its first ayah -------------------------------
  useEffect(() => {
    setSelectedAyah(1);
    write(SELECTED_KEY, 1);
    setPlaying(false);
  }, [surahNumber]);

  // ---- load the surah text: it ships inside the app -----------------------
  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setError(null);
    fetchSurahText(surahNumber)
      .then((text) => {
        if (cancelled) return;
        setSurah(text);
        setStatus('ready');
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : 'تعذّر تحميل السورة');
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [surahNumber]);

  // ---- the recitation is the one part that needs the network ---------------
  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    setAudioOffline(false);
    setRecitation(null);
    setAyahTimings([]);
    setWordTimings([]);

    const apply = (audioUrl: string, durationMs: number, ayahs: AyahTiming[], words: WordTiming[]): void => {
      setRecitation({ audioUrl, durationMs });
      setAyahTimings(ayahs);
      setWordTimings(words);
      setDurationMs(durationMs);
    };

    // a downloaded surah plays from the device, timings and all
    getSurah(surahNumber, reciterCode)
      .catch(() => null)
      .then((stored) => {
        if (cancelled) return;
        if (stored !== null) {
          objectUrl = URL.createObjectURL(stored.blob);
          apply(objectUrl, stored.durationMs, stored.ayahTimings, stored.wordTimings);
          return undefined;
        }
        return Promise.all([
          fetchRecitation(surahNumber),
          fetchAyahTimings(surahNumber),
          fetchWordTimings(surahNumber).catch((): WordTiming[] => []),
        ])
          .then(([audio, ayahs, words]) => {
            if (cancelled) return;
            apply(audio.audioUrl, audio.durationMs, ayahs, words);
          })
          .catch(() => {
            if (cancelled) return;
            setAudioOffline(true);
          });
      });

    return () => {
      cancelled = true;
      if (objectUrl !== null) URL.revokeObjectURL(objectUrl);
    };
  }, [surahNumber, reciterCode]);

  // ---- tafsir for the chosen edition ---------------------------------------
  useEffect(() => {
    let cancelled = false;
    setTafsirStatus('loading');
    fetchTafsir(surahNumber, editionId)
      .then((next) => {
        if (cancelled) return;
        setTafsir(next);
        setTafsirStatus('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setTafsirStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [surahNumber, editionId]);

  // ---- the audio element ----------------------------------------------------
  useEffect(() => {
    if (recitation === null) return;
    const audio = new Audio(recitation.audioUrl);
    audio.preload = 'metadata';
    audio.playbackRate = rate;
    audioRef.current = audio;

    const tick = (): void => {
      const nowMs = audio.currentTime * 1000;
      setTimeMs(nowMs);
      const stopAt = stopAtRef.current;
      if (stopAt !== null && nowMs >= stopAt) {
        stopAtRef.current = null;
        audio.pause();
        setPlaying(false);
        return;
      }
      if (!audio.paused) frameRef.current = requestAnimationFrame(tick);
    };

    const onPlay = (): void => {
      setPlaying(true);
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = requestAnimationFrame(tick);
    };
    const onPause = (): void => {
      setPlaying(false);
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
    const onLoaded = (): void => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) setDurationMs(audio.duration * 1000);
    };
    const onEnded = (): void => {
      const timings = ayahTimingsRef.current;
      const current = ayahAt(timings, audio.currentTime * 1000 - 200) ?? 1;
      if (repeatRef.current) {
        audio.currentTime = ayahStart(timings, current) / 1000;
        void audio.play();
        return;
      }
      setPlaying(false);
    };

    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('ended', onEnded);
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      audio.pause();
      audio.src = '';
      audioRef.current = null;
    };
  }, [recitation, rate]);

  useEffect(() => {
    if (audioRef.current !== null) audioRef.current.playbackRate = rate;
    write(RATE_KEY, rate);
  }, [rate]);

  // ---- derived position -----------------------------------------------------
  const total = surah?.meta.ayahCount ?? 0;
  const playingAyah = useMemo(() => (playing ? ayahAt(ayahTimings, timeMs) : null), [playing, ayahTimings, timeMs]);
  const activeAyah = playingAyah ?? selectedAyah;
  const activeWord = useMemo(
    () => (playingAyah === null ? null : wordAt(wordTimings, playingAyah, timeMs)),
    [playingAyah, wordTimings, timeMs],
  );

  const selectAyah = useCallback(
    (ayah: number) => {
      const next = clampAyah(ayah, total);
      setSelectedAyah(next);
      write(SELECTED_KEY, next);
    },
    [total],
  );

  const playAyah = useCallback(
    (ayah: number) => {
      const audio = audioRef.current;
      if (audio === null) return;
      stopAtRef.current = null;
      audio.currentTime = ayahStart(ayahTimingsRef.current, ayah) / 1000;
      void audio.play();
      selectAyah(ayah);
    },
    [selectAyah],
  );

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (audio === null) return;
    if (audio.paused) {
      stopAtRef.current = null;
      if (audio.currentTime === 0 && ayahTimings.length > 0) {
        audio.currentTime = ayahStart(ayahTimings, selectedAyah) / 1000;
      }
      void audio.play();
    } else {
      audio.pause();
    }
  }, [ayahTimings, selectedAyah]);

  const next = useCallback(() => {
    const target = clampAyah(activeAyah + 1, total);
    selectAyah(target);
    if (playing) playAyah(target);
  }, [activeAyah, total, selectAyah, playing, playAyah]);

  const previous = useCallback(() => {
    const target = clampAyah(activeAyah - 1, total);
    selectAyah(target);
    if (playing) playAyah(target);
  }, [activeAyah, total, selectAyah, playing, playAyah]);

  const setEdition = useCallback((next: string) => {
    setEditionId(next);
    write(EDITION_KEY, next);
  }, []);

  const seekRatio = useCallback((ratio: number) => {
    const audio = audioRef.current;
    if (audio === null || durationMs <= 0) return;
    audio.currentTime = Math.min(1, Math.max(0, ratio)) * (durationMs / 1000);
    setTimeMs(ratio * durationMs);
  }, [durationMs]);

  return {
    status,
    error,
    surah,
    recitation,
    ayahTimings,
    wordTimings,
    tafsir,
    tafsirStatus,
    audioOffline,
    editionId,
    playing,
    timeMs,
    durationMs,
    rate,
    repeat,
    activeAyah,
    activeWord,
    selectedAyah,
    selectAyah,
    toggle,
    playAyah,
    next,
    previous,
    setEdition,
    setRate: setRateState,
    toggleRepeat: () => setRepeat((value) => !value),
    seekRatio,
  };
}
