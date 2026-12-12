import { Fragment } from 'react';
import type { Ayah } from '../data/types';
import { arabicNumber } from '../lib/timings';
import { groupOf, parseTajweed } from '../lib/tajweed';

interface AyahViewProps {
  /** Page mode renders more than one surah, so the anchor id needs a prefix. */
  idPrefix?: string;
  ayah: Ayah;
  activeAyah: number;
  activeWord: number | null;
  selectedAyah: number;
  playing: boolean;
  tajweedOn?: boolean;
  tafsirText: string | null;
  tafsirSource: string | null;
  onSelectAyah: (ayah: number) => void;
  onPlayAyah: (ayah: number) => void;
}

/**
 * One ayah. The words are spans rather than buttons: three hundred tab stops
 * would bury the page for keyboard users, so the ayah's own tools carry the
 * accessible path to the same panel.
 */
export function AyahView({
  idPrefix = 'ayah-',
  ayah,
  activeAyah,
  activeWord,
  selectedAyah,
  playing,
  tajweedOn = false,
  tafsirText,
  tafsirSource,
  onSelectAyah,
  onPlayAyah,
}: AyahViewProps) {
  const isActive = activeAyah === ayah.number;
  const isSelected = selectedAyah === ayah.number;
  const isReciting = playing && isActive;

  return (
    <li
      id={`${idPrefix}${ayah.number}`}
      className={`ayah${isActive ? ' is-active' : ''}${isSelected ? ' is-selected' : ''}${isReciting ? ' is-reciting' : ''}`}
      aria-current={isActive ? 'true' : undefined}
    >
      <div className="ayah__line">
        <span className="ayah__text">
          {tajweedOn && ayah.tajweed !== undefined ? (
            <span className="word word--tajweed" onClick={() => onSelectAyah(ayah.number)}>
              {parseTajweed(ayah.tajweed).map((part, index) =>
                part.rule === null ? (
                  part.text
                ) : (
                  <span key={index} className={`tj tj--${groupOf(part.rule) ?? 'none'}`} data-rule={part.rule}>
                    {part.text}
                  </span>
                ),
              )}{' '}
            </span>
          ) : (
            ayah.words.map((word) => (
              <Fragment key={word.index}>
                <span
                  className={`word${isReciting && activeWord === word.index ? ' is-sounding' : ''}`}
                  data-word={word.index}
                  onClick={() => onSelectAyah(ayah.number)}
                >
                  {word.uthmani}
                </span>{' '}
              </Fragment>
            ))
          )}
        </span>
        <span className="ayah__marker" aria-label={`الآية ${arabicNumber(ayah.number)}`}>
          {arabicNumber(ayah.number)}
        </span>
      </div>

      <div className="ayah__tools">
        <button
          type="button"
          className="tool"
          onClick={() => onPlayAyah(ayah.number)}
          aria-label={`استمع إلى الآية ${arabicNumber(ayah.number)}`}
        >
          <span className="tool__glyph" aria-hidden="true">▶</span>
        </button>
        <button
          type="button"
          className="tool tool--label"
          onClick={() => onSelectAyah(ayah.number)}
          aria-pressed={isSelected}
        >
          تفسير
        </button>
      </div>

      {isSelected && tafsirText !== null && (
        <div className="ayah__tafsir">
          <p className="ayah__tafsir-text">{tafsirText}</p>
          {tafsirSource !== null && <p className="ayah__tafsir-source">المصدر: {tafsirSource}</p>}
        </div>
      )}
    </li>
  );
}
