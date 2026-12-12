import { useEffect, useMemo, useState } from 'react';
import {
  CAIRO,
  PRAYER_LABEL,
  formatHour,
  nextPrayer,
  prayerTimes,
  qiblaBearing,
  type Coords,
  type PrayerName,
} from '../lib/prayer';
import { KEYS, load, save } from '../lib/store';

const ROWS: PrayerName[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

interface Saved {
  coords: Coords;
  label: string;
}

function hijri(date: Date): string {
  try {
    return new Intl.DateTimeFormat('ar-EG-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
  } catch {
    return '';
  }
}

function unit(n: number, one: string, two: string, few: string, many: string): string {
  const digits = n.toLocaleString('ar-EG');
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${digits} ${few}`;
  return `${digits} ${many}`;
}

function countdown(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const hours = unit(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة');
  const mins = unit(m, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة');
  if (h === 0) return `بعد ${mins}`;
  if (m === 0) return `بعد ${hours}`;
  return `بعد ${hours} و${mins}`;
}

export function PrayerScreen() {
  const [where, setWhere] = useState<Saved>(() =>
    load<Saved>(KEYS.place, { coords: CAIRO, label: 'القاهرة (افتراضي)' }),
  );
  const [note, setNote] = useState('');
  const [now, setNow] = useState(() => new Date());
  const [heading, setHeading] = useState<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 20000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    function onOrient(event: DeviceOrientationEvent & { webkitCompassHeading?: number }): void {
      if (typeof event.webkitCompassHeading === 'number') setHeading(event.webkitCompassHeading);
      else if (event.absolute && typeof event.alpha === 'number') setHeading(360 - event.alpha);
    }
    window.addEventListener('deviceorientationabsolute', onOrient as EventListener);
    window.addEventListener('deviceorientation', onOrient as EventListener);
    return () => {
      window.removeEventListener('deviceorientationabsolute', onOrient as EventListener);
      window.removeEventListener('deviceorientation', onOrient as EventListener);
    };
  }, []);

  const times = useMemo(
    () =>
      prayerTimes(
        { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() },
        where.coords,
        -now.getTimezoneOffset() / 60,
      ),
    [now.getFullYear(), now.getMonth(), now.getDate(), where],
  );
  const hours = now.getHours() + now.getMinutes() / 60;
  const next = nextPrayer(times, hours);
  const bearing = qiblaBearing(where.coords);
  const arrow = heading === null ? bearing : (bearing - heading + 360) % 360;

  function locate(): void {
    if (!('geolocation' in navigator)) {
      setNote('الجهاز مش بيدّي الموقع. الأوقات محسوبة على القاهرة.');
      return;
    }
    setNote('جارٍ تحديد موقعك…');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const next: Saved = {
          coords: { lat: position.coords.latitude, lng: position.coords.longitude },
          label: 'موقعك الحالي',
        };
        setWhere(next);
        save(KEYS.place, next);
        setNote('');
      },
      () => setNote('ما قدرتش أوصل لموقعك. اسمح بالموقع من إعدادات المتصفح أو التطبيق، والأوقات دلوقتي على القاهرة.'),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 },
    );
  }

  return (
    <section className="panel prayer" aria-label="مواقيت الصلاة والقبلة">
      <div className="prayer__head">
        <p className="prayer__date">{hijri(now)}</p>
        <p className="prayer__next">
          {PRAYER_LABEL[next.name]} <span>{countdown(next.inMinutes)}</span>
        </p>
      </div>

      <ul className="rows">
        {ROWS.map((name) => (
          <li key={name} className={`row row--time${name === next.name ? ' is-current' : ''}`}>
            <span className="row__name">{PRAYER_LABEL[name]}</span>
            <span className="row__page">{formatHour(times[name])}</span>
          </li>
        ))}
      </ul>

      <p className="group">مكان الحساب</p>
      <div className="set">
        <div className="set__row">
          <span className="set__name">{where.label}</span>
          <button type="button" className="pill" onClick={locate}>
            حدّد موقعي
          </button>
        </div>
        {note !== '' && <p className="set__note">{note}</p>}
        <p className="set__note">طريقة الحساب: الهيئة المصرية العامة للمساحة (الفجر ١٩٫٥° والعشاء ١٧٫٥°). بتتحسب على الجهاز من غير نت.</p>
      </div>

      <p className="group">اتجاه القبلة</p>
      <div className="qibla">
        <div className="qibla__dial" aria-hidden="true">
          <span className="qibla__n">ش</span>
          <span className="qibla__arrow" style={{ transform: `rotate(${arrow}deg)` }} />
        </div>
        <p className="qibla__text">
          القبلة {Math.round(bearing).toLocaleString('ar-EG')}° من الشمال
          <span>{heading === null ? 'وجّه أعلى الجهاز ناحية الشمال، أو حرّك الجهاز لو فيه بوصلة.' : 'السهم بيتحرك مع الجهاز.'}</span>
        </p>
      </div>
    </section>
  );
}
