'use client';

/**
 * The name of a group over its photos (phase1395; owner 2026-12-28:
 * 「同一个组别的照片能不能也显示组名出来便于review」), across the whole row: on a
 * community's board whose photos came put together by kind, and on a city's or
 * a metro area's, by the parts its film is told in (phase1410).
 */
import type { BoardShot } from '@/lib/review/boards';
import { useWords } from './lang';

export function GroupHead({
  of,
}: {
  of: { group: NonNullable<BoardShot['group']>; count: number } | undefined;
}) {
  const w = useWords();
  if (!of) return null;
  return (
    <h3 className="col-span-full mt-1 mb-0 flex items-baseline gap-2 border-line border-b pb-1 font-semibold text-[14px] text-green first:mt-0">
      {w.groups[of.group]}
      <span className="font-normal text-[12.5px] text-ink2">{w.photos(of.count)}</span>
    </h3>
  );
}
