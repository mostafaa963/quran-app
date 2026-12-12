/**
 * Prayer times and the qibla, worked out on the device from the sun's position.
 * No server and no network. Default method is the Egyptian General Authority
 * of Survey: Fajr at 19.5 degrees, Isha at 17.5 degrees, standard Asr.
 */
export interface Coords {
  lat: number;
  lng: number;
}

export interface PrayerTimes {
  fajr: number;
  sunrise: number;
  dhuhr: number;
  asr: number;
  maghrib: number;
  isha: number;
}

export type PrayerName = keyof PrayerTimes;

export const PRAYER_LABEL: Record<PrayerName, string> = {
  fajr: 'الفجر',
  sunrise: 'الشروق',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
};

export const CAIRO: Coords = { lat: 30.0444, lng: 31.2357 };
export const KAABA: Coords = { lat: 21.4225, lng: 39.8262 };

const rad = (d: number): number => (d * Math.PI) / 180;
const deg = (r: number): number => (r * 180) / Math.PI;
const fix = (a: number, b: number): number => {
  const r = a - b * Math.floor(a / b);
  return r < 0 ? r + b : r;
};

function julian(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5;
}

function sun(jd: number): { decl: number; eqt: number } {
  const d = jd - 2451545;
  const g = fix(357.529 + 0.98560028 * d, 360);
  const q = fix(280.459 + 0.98564736 * d, 360);
  const l = fix(q + 1.915 * Math.sin(rad(g)) + 0.02 * Math.sin(rad(2 * g)), 360);
  const e = 23.439 - 0.00000036 * d;
  const ra = fix(deg(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(l)), Math.cos(rad(l)))) / 15, 24);
  return { decl: deg(Math.asin(Math.sin(rad(e)) * Math.sin(rad(l)))), eqt: q / 15 - ra };
}

/** Times as hours of the local day (e.g. 5.3 = 05:18), for the given calendar date and UTC offset in hours. */
export function prayerTimes(
  date: { year: number; month: number; day: number },
  where: Coords,
  utcOffset: number,
  fajrAngle = 19.5,
  ishaAngle = 17.5,
): PrayerTimes {
  const jd = julian(date.year, date.month, date.day) - where.lng / (15 * 24);
  const midDay = (t: number): number => fix(12 - sun(jd + t).eqt, 24);
  const angleTime = (angle: number, t: number, ccw: boolean): number => {
    const { decl } = sun(jd + t);
    const v =
      (1 / 15) *
      deg(
        Math.acos(
          (-Math.sin(rad(angle)) - Math.sin(rad(decl)) * Math.sin(rad(where.lat))) /
            (Math.cos(rad(decl)) * Math.cos(rad(where.lat))),
        ),
      );
    return midDay(t) + (ccw ? -v : v);
  };
  const asrTime = (t: number): number => {
    const { decl } = sun(jd + t);
    const x = 1 + Math.tan(rad(Math.abs(where.lat - decl)));
    const angle = -deg(Math.atan(1 / x));
    return angleTime(angle, t, false);
  };
  const horizon = 0.833;
  const raw = {
    fajr: angleTime(fajrAngle, 5 / 24, true),
    sunrise: angleTime(horizon, 6 / 24, true),
    dhuhr: midDay(12 / 24),
    asr: asrTime(13 / 24),
    maghrib: angleTime(horizon, 18 / 24, false),
    isha: angleTime(ishaAngle, 18 / 24, false),
  };
  const shift = utcOffset - where.lng / 15;
  return {
    fajr: raw.fajr + shift,
    sunrise: raw.sunrise + shift,
    dhuhr: raw.dhuhr + shift,
    asr: raw.asr + shift,
    maghrib: raw.maghrib + shift,
    isha: raw.isha + shift,
  };
}

/** Compass bearing from `from` to the Kaaba, in degrees from true north. */
export function qiblaBearing(from: Coords): number {
  const dLng = rad(KAABA.lng - from.lng);
  const y = Math.sin(dLng);
  const x = Math.cos(rad(from.lat)) * Math.tan(rad(KAABA.lat)) - Math.sin(rad(from.lat)) * Math.cos(dLng);
  return fix(deg(Math.atan2(y, x)), 360);
}

export function formatHour(hours: number): string {
  const total = Math.round(fix(hours, 24) * 60) % 1440;
  const h = Math.floor(total / 60);
  const m = total % 60;
  const period = h >= 12 ? 'م' : 'ص';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12.toLocaleString('ar-EG')}:${m.toLocaleString('ar-EG', { minimumIntegerDigits: 2, useGrouping: false })} ${period}`;
}

const ORDER: PrayerName[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

/** The next prayer after `nowHours`; after Isha it is tomorrow's Fajr. */
export function nextPrayer(times: PrayerTimes, nowHours: number): { name: PrayerName; inMinutes: number } {
  for (const name of ORDER) {
    if (times[name] > nowHours) return { name, inMinutes: Math.round((times[name] - nowHours) * 60) };
  }
  return { name: 'fajr', inMinutes: Math.round((times.fajr + 24 - nowHours) * 60) };
}
