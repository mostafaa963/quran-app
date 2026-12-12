import type { Ayah, WordGloss } from '../data/types';
import { arabicNumber } from '../lib/timings';

interface WordCardProps {
  ayah: Ayah | null;
  ayahNumber: number;
  selectedWord: number | null;
  glosses: WordGloss[];
  onPickWord: (word: number | null) => void;
  onPlayWord: (ayah: number, word: number) => void;
}

/**
 * The word panel. Arabic meanings are not published by any of the keyless
 * sources, so the English gloss is shown with its source and never translated
 * here; the plain spelling and the word's own audio come from the same edition
 * as the page.
 */
export function WordCard({ ayah, ayahNumber, selectedWord, glosses, onPickWord, onPlayWord }: WordCardProps) {
  if (ayah === null) return null;
  const picked = selectedWord === null ? null : ayah.words.find((word) => word.index === selectedWord) ?? null;
  const gloss = picked === null ? null : glosses.find((entry) => entry.position === picked.index) ?? null;

  return (
    <section className="words" aria-label="معاني الكلمات">
      <header className="words__head">
        <p className="words__kicker">كلمات الآية {arabicNumber(ayahNumber)}</p>
        <button
          type="button"
          className="words__all"
          onClick={() => onPickWord(null)}
          aria-pressed={picked === null}
        >
          كل الكلمات
        </button>
      </header>

      {picked !== null ? (
        <div className="words__focus">
          <p className="words__uthmani">{picked.uthmani}</p>
          <p className="words__plain">بالرسم الإملائي: {picked.plain}</p>
          {gloss !== null && (
            <p className="words__gloss">
              <span className="words__gloss-label">المعنى بالإنجليزية (ummahapi)</span>
              <span className="words__gloss-en" dir="ltr">
                {gloss.gloss}
              </span>
            </p>
          )}
          <button type="button" className="words__listen" onClick={() => onPlayWord(ayahNumber, picked.index)}>
            استمع للكلمة وحدها
          </button>
        </div>
      ) : (
        <ul className="words__list">
          {ayah.words.map((word) => {
            const entry = glosses.find((item) => item.position === word.index);
            return (
              <li key={word.index} className="words__row">
                <button type="button" className="words__word" onClick={() => onPickWord(word.index)}>
                  {word.uthmani}
                </button>
                <span className="words__row-gloss">{entry?.gloss ?? '—'}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
