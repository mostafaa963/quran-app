import { useEffect, useState } from 'react';
import { RECITERS, TAFSIR_EDITIONS, styleLabel } from '../data/quran';
import { LEGEND } from '../lib/tajweed';
import { AudioPanel } from '../components/AudioPanel';
import type { SurahEntry } from '../data/types';
import { APP_CODE, APP_VERSION } from '../lib/version';
import { frameStats, watchFrames, type FrameStats } from '../lib/perf';

interface SettingsScreenProps {
  reciter: string;
  onReciter: (code: string) => void;
  edition: string;
  onEdition: (id: string) => void;
  rate: number;
  onRate: (rate: number) => void;
  scale: number;
  onScale: (scale: number) => void;
  tajweedOn: boolean;
  onTajweed: (on: boolean) => void;
  tajweedSource: string;
  onShare: () => void;
  shareNote: string;
  turnStyle: 'slide' | 'none';
  onTurnStyle: (style: 'slide' | 'none') => void;
  surahs: SurahEntry[];
  reciterName: string;
  onNav: (next: 'prayer') => void;
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`switch${on ? ' is-on' : ''}`} onClick={() => onChange(!on)}>
      <span className="switch__knob" />
    </button>
  );
}

function Stepper({ label, value, onMinus, onPlus }: { label: string; value: string; onMinus: () => void; onPlus: () => void }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" onClick={onMinus} aria-label="أقل">−</button>
      <span className="stepper__value">{value}</span>
      <button type="button" onClick={onPlus} aria-label="أكثر">+</button>
    </div>
  );
}

export function SettingsScreen(props: SettingsScreenProps) {
  const rate = props.rate;
  const scale = props.scale;
  const [audioOpen, setAudioOpen] = useState(false);
  const [stats, setStats] = useState<FrameStats>(() => frameStats());

  // the numbers come from this device, measured while it was running the reader
  useEffect(() => {
    watchFrames();
    const timer = window.setInterval(() => setStats(frameStats()), 1200);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section className="panel settings" aria-label="الإعدادات">
      <p className="group">تغيير القارئ والتفسير</p>
      <div className="set">
        <label className="set__row">
          <span className="set__name">اختيار القارئ</span>
          <select value={props.reciter} onChange={(event) => props.onReciter(event.target.value)}>
            {RECITERS.map((item) => (
              <option key={item.code} value={item.code}>
                {item.name} · {styleLabel(item.style)}
              </option>
            ))}
          </select>
        </label>
        <label className="set__row">
          <span className="set__name">اختيار كتاب التفسير</span>
          <select value={props.edition} onChange={(event) => props.onEdition(event.target.value)}>
            {TAFSIR_EDITIONS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="group">إدارة إعدادات الصلاة</p>
      <div className="set">
        <button type="button" className="set__row set__row--link" onClick={() => props.onNav('prayer')}>
          <span className="set__name">أوقات الصلاة</span>
          <span className="set__chev" aria-hidden="true">‹</span>
        </button>
        <button type="button" className="set__row set__row--link" onClick={() => props.onNav('prayer')}>
          <span className="set__name">إتجاه القبلة</span>
          <span className="set__chev" aria-hidden="true">‹</span>
        </button>
      </div>

      <p className="group">إدارة الإعدادات العامة</p>
      <div className="set">
        <div className="set__row">
          <span className="set__name">ألوان التجويد</span>
          <Toggle on={props.tajweedOn} onChange={props.onTajweed} label="ألوان التجويد" />
        </div>
        {props.tajweedOn && (
          <div className="legend legend--settings" aria-label="دليل ألوان التجويد">
            <ul className="legend__list">
              {LEGEND.map((item) => (
                <li key={item.group} className="legend__item">
                  <span className="legend__dot" style={{ background: item.color }} aria-hidden="true" />
                  {item.label}
                </li>
              ))}
            </ul>
            {props.tajweedSource !== '' && <p className="legend__source">نص التجويد: {props.tajweedSource} · alquran.cloud</p>}
          </div>
        )}
        <div className="set__row">
          <span className="set__name">حجم الخط</span>
          <Stepper
            label="حجم الخط"
            value={`${Math.round(scale * 100).toLocaleString('ar-EG')}٪`}
            onMinus={() => props.onScale(Math.max(0.8, Math.round((scale - 0.1) * 10) / 10))}
            onPlus={() => props.onScale(Math.min(1.5, Math.round((scale + 0.1) * 10) / 10))}
          />
        </div>
        <div className="set__row">
          <span className="set__name">حركة تقليب الصفحة</span>
          <div className="choice" role="group" aria-label="حركة تقليب الصفحة">
            <button
              type="button"
              className={`choice__item${props.turnStyle === 'slide' ? ' is-on' : ''}`}
              aria-pressed={props.turnStyle === 'slide'}
              onClick={() => props.onTurnStyle('slide')}
            >
              حركة عادية
            </button>
            <button
              type="button"
              className={`choice__item${props.turnStyle === 'none' ? ' is-on' : ''}`}
              aria-pressed={props.turnStyle === 'none'}
              onClick={() => props.onTurnStyle('none')}
            >
              بدون حركة
            </button>
          </div>
        </div>
        <div className="set__row">
          <span className="set__name">سرعة القراءة</span>
          <Stepper
            label="سرعة القراءة"
            value={`${rate.toLocaleString('ar-EG')} ×`}
            onMinus={() => props.onRate(Math.max(0.5, Math.round((rate - 0.25) * 100) / 100))}
            onPlus={() => props.onRate(Math.min(2, Math.round((rate + 0.25) * 100) / 100))}
          />
        </div>
      </div>

      <p className="group">الصوت أوفلاين</p>
      <div className="set">
        <button
          type="button"
          className="set__row set__row--link"
          onClick={() => setAudioOpen((open) => !open)}
          aria-expanded={audioOpen}
        >
          <span className="set__name">تنزيل تلاوة السور على الجهاز</span>
          <span className="set__chev" aria-hidden="true">{audioOpen ? '⌄' : '‹'}</span>
        </button>
        {audioOpen && (
          <AudioPanel surahs={props.surahs} reciter={props.reciter} reciterName={props.reciterName} />
        )}
      </div>

      <p className="group">الدعم</p>
      <div className="set">
        <button type="button" className="set__row set__row--link" onClick={props.onShare}>
          <span className="set__name">مشاركة</span>
          <span className="set__chev" aria-hidden="true">‹</span>
        </button>
        {props.shareNote !== '' && <p className="set__note">{props.shareNote}</p>}
        <div className="about">
          <p className="about__title">معلومات</p>
          <p className="about__stamp">
            الإصدار <bdi dir="ltr">{APP_VERSION} ({APP_CODE})</bdi>
          </p>
          <p className="about__stamp">
            فريمات الجهاز (مللي): <bdi dir="ltr">p50 {stats.p50} · p95 {stats.p95} · max {stats.worst}</bdi> ·{' '}
            <bdi dir="ltr">{stats.fps} fps</bdi>
          </p>
          <p className="about__stamp">
            زمن التقليبة (مللي): <bdi dir="ltr">p50 {stats.turnP50} · p95 {stats.turnP95}</bdi>
          </p>
          <p>المصحف برواية حفص عن عاصم. النص والتلاوة والتوقيتات من mp3quran.net. التفسير والتجويد الملوّن وصفحات المصحف من alquran.cloud. النص والتفسير يشتغلوا من غير نت، والتلاوة محتاجة اتصال.</p>
        </div>
      </div>
    </section>
  );
}
