/**
 * Percho's mark over a film on a page an agent shares (phase932; owner:
 * 「分享网页里的视频要有logo和水印 花钱可以取消」): the icon and the name at the
 * top, centred, over a soft shade. Sized to the film, not the screen; taps go
 * through it to the player.
 *
 * Until phase1063.7 it also laid one large see-through "Percho" across the
 * middle, as the shared video FILES still do (`markHtml` in
 * `lib/share/share-cut.ts`). Owner, 2026-12-18, on a buyer's page: 「水印去掉或者
 * 弄得再浅不要影响观看」 — on a page the film is what a buyer came to watch, so
 * the word over the picture is gone and what is left is lighter.
 */
export function FilmMark() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 select-none"
      style={{ containerType: 'inline-size' }}
    >
      <div
        className="absolute inset-x-0 top-0"
        style={{ height: '20cqw', background: 'linear-gradient(rgba(0,0,0,.22),rgba(0,0,0,0))' }}
      />
      <div
        className="absolute inset-x-0 flex items-center justify-center opacity-80"
        style={{ top: '4cqw', gap: '1.8cqw' }}
      >
        <img
          src="/site/icon.png"
          alt=""
          className="rounded-[22%]"
          style={{ width: '7cqw', height: '7cqw' }}
        />
        <span
          className="font-bold text-white"
          style={{
            fontSize: '4.2cqw',
            letterSpacing: '-0.01em',
            textShadow: '0 1px 6px rgba(0,0,0,.45)',
          }}
        >
          Percho
        </span>
      </div>
    </div>
  );
}
