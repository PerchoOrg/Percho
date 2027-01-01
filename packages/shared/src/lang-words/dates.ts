/** The dates the app writes in English — "Dec 4", "Dec 2026", "2 December 2026" — a month at a time. */
import type { Said } from '../lang-tx';

/** English in full, then Spanish short and in full; the other three count their months. */
const MONTHS = [
  ['January', 'ene', 'enero'],
  ['February', 'feb', 'febrero'],
  ['March', 'mar', 'marzo'],
  ['April', 'abr', 'abril'],
  ['May', 'may', 'mayo'],
  ['June', 'jun', 'junio'],
  ['July', 'jul', 'julio'],
  ['August', 'ago', 'agosto'],
  ['September', 'sep', 'septiembre'],
  ['October', 'oct', 'octubre'],
  ['November', 'nov', 'noviembre'],
  ['December', 'dic', 'diciembre'],
] as const;

export const DATES: Readonly<Record<string, Said>> = Object.fromEntries(
  MONTHS.flatMap(([english, es, spanish], i): [string, Said][] => {
    const m = i + 1;
    const short = english.slice(0, 3);
    const byDay: Said = [`${m} 月 {n} 日`, `${m}월 {n}일`, `{n} ${es}`, `{n}/${m}`];
    const byYear: Said = [`{y} 年 ${m} 月`, `{y}년 ${m}월`, `${es} {y}`, `${m}/{y}`];
    const whole: Said = [
      `{y} 年 ${m} 月 {n} 日`,
      `{y}년 ${m}월 {n}일`,
      `{n} de ${spanish} de {y}`,
      `{n}/${m}/{y}`,
    ];
    return [
      [short, [`${m} 月`, `${m}월`, es, `Th${m}`]],
      [`${short} {n}`, byDay],
      [`${short} {y}`, byYear],
      [`${short} {n}, {y}`, whole],
      [`${english} {y}`, [byYear[0], byYear[1], `${spanish} de {y}`, `tháng ${m}/{y}`]],
      [`{n} ${english} {y}`, whole],
    ];
  }),
);
