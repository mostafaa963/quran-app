import { RECITERS, TAFSIR_EDITIONS, styleLabel } from '../data/quran';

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
  helpOn: boolean;
  onHelp: (on: boolean) => void;
  onShare: () => void;
  shareNote: string;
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
  return (
    <section className="panel settings" aria-label="الإعدادات">
      <p className="group">القارئ والتفسير</p>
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

      <p className="group">القراءة</p>
      <div className="set">
        <div className="set__row">
          <span className="set__name">ألوان التجويد</span>
          <Toggle on={props.tajweedOn} onChange={props.onTajweed} label="ألوان التجويد" />
        </div>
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
          <span className="set__name">سرعة القراءة</span>
          <Stepper
            label="سرعة القراءة"
            value={`${rate.toLocaleString('ar-EG')} ×`}
            onMinus={() => props.onRate(Math.max(0.5, Math.round((rate - 0.25) * 100) / 100))}
            onPlus={() => props.onRate(Math.min(2, Math.round((rate + 0.25) * 100) / 100))}
          />
        </div>
        <div className="set__row">
          <span className="set__name">إظهار المساعدة عند البدء</span>
          <Toggle on={props.helpOn} onChange={props.onHelp} label="إظهار المساعدة عند البدء" />
        </div>
      </div>

      <p className="group">الدعم</p>
      <div className="set">
        <button type="button" className="set__row set__row--link" onClick={props.onShare}>
          <span className="set__name">مشاركة</span>
          <span className="set__chev" aria-hidden="true">‹</span>
        </button>
        {props.shareNote !== '' && <p className="set__note">{props.shareNote}</p>}
        <div className="about">
          <p className="about__title">معلومات عنا</p>
          <p>المصحف برواية حفص عن عاصم. النص والتلاوة والتوقيتات من mp3quran.net. التفسير والتجويد الملوّن وصفحات المصحف من alquran.cloud. النص والتفسير يشتغلوا من غير نت، والتلاوة محتاجة اتصال.</p>
        </div>
      </div>
    </section>
  );
}
