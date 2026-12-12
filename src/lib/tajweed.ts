/**
 * The tajweed edition marks each rule as [x[text] or [x:id[text]. This only
 * reads those marks into segments; the letters inside are never changed.
 */
export interface TajweedSegment {
  rule: string | null;
  text: string;
}

export function parseTajweed(raw: string): TajweedSegment[] {
  const out: TajweedSegment[] = [];
  let i = 0;
  let plain = '';
  const flush = (): void => {
    if (plain !== '') out.push({ rule: null, text: plain });
    plain = '';
  };
  while (i < raw.length) {
    const ch = raw[i];
    if (ch === '[') {
      const match = /^\[([a-z])(?::\d+)?\[/.exec(raw.slice(i, i + 16));
      const close = match === null ? -1 : raw.indexOf(']', i + match[0].length);
      if (match !== null && close !== -1) {
        flush();
        out.push({ rule: match[1] ?? null, text: raw.slice(i + match[0].length, close) });
        i = close + 1;
        continue;
      }
    }
    plain += ch;
    i += 1;
  }
  flush();
  return out;
}

export interface TajweedRule {
  code: string;
  label: string;
  hint: string;
  group: 'madd' | 'ghunna' | 'ikhfa' | 'idgham' | 'qalqala' | 'silent';
}

/** One colour per family, so a page reads as a few colours rather than a rainbow. */
export const TAJWEED_RULES: TajweedRule[] = [
  { code: 'n', label: 'مدّ طبيعي', hint: 'حركتان', group: 'madd' },
  { code: 'p', label: 'مدّ جائز', hint: '٢ أو ٤ أو ٦ حركات', group: 'madd' },
  { code: 'o', label: 'مدّ لازم متصل', hint: '٤ أو ٥ حركات', group: 'madd' },
  { code: 'm', label: 'مدّ لازم', hint: '٦ حركات', group: 'madd' },
  { code: 'g', label: 'غنّة', hint: 'حركتان', group: 'ghunna' },
  { code: 'f', label: 'إخفاء', hint: '', group: 'ikhfa' },
  { code: 'c', label: 'إخفاء شفوي', hint: '', group: 'ikhfa' },
  { code: 'i', label: 'إقلاب', hint: '', group: 'ikhfa' },
  { code: 'a', label: 'إدغام بغنّة', hint: '', group: 'idgham' },
  { code: 'u', label: 'إدغام بلا غنّة', hint: '', group: 'idgham' },
  { code: 'w', label: 'إدغام شفوي', hint: '', group: 'idgham' },
  { code: 'd', label: 'إدغام متجانسين', hint: '', group: 'idgham' },
  { code: 'b', label: 'إدغام متقاربين', hint: '', group: 'idgham' },
  { code: 'q', label: 'قلقلة', hint: '', group: 'qalqala' },
  { code: 'h', label: 'همزة وصل', hint: '', group: 'silent' },
  { code: 'l', label: 'لام شمسية', hint: '', group: 'silent' },
  { code: 's', label: 'حرف لا يُنطق', hint: '', group: 'silent' },
];

export const LEGEND: { group: TajweedRule['group']; label: string; color: string }[] = [
  { group: 'madd', label: 'المدود', color: 'var(--tj-madd)' },
  { group: 'ghunna', label: 'الغنّة', color: 'var(--tj-ghunna)' },
  { group: 'ikhfa', label: 'الإخفاء والإقلاب', color: 'var(--tj-ikhfa)' },
  { group: 'idgham', label: 'الإدغام', color: 'var(--tj-idgham)' },
  { group: 'qalqala', label: 'القلقلة', color: 'var(--tj-qalqala)' },
  { group: 'silent', label: 'لا يُنطق', color: 'var(--tj-silent)' },
];

export function groupOf(code: string): TajweedRule['group'] | null {
  return TAJWEED_RULES.find((rule) => rule.code === code)?.group ?? null;
}
