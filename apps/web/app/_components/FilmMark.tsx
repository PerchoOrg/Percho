/**
 * Percho's mark over a film on a page an agent shares (phase932; owner:
 * 「分享网页里的视频要有logo和水印 花钱可以取消」): the icon and the name at the
 * top, centred, over a soft shade, and one large see-through "Percho" across
 * the middle — the mark the shared video files carry (`markHtml` in
 * `lib/share/share-cut.ts`, the owner's pick "B" of `/demos/share-watermark-v1`).
 * Sized to the film, not the screen; taps go through it to the player.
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
        style={{ height: '26cqw', background: 'linear-gradient(rgba(0,0,0,.38),rgba(0,0,0,0))' }}
      />
      <div
        className="absolute inset-x-0 flex items-center justify-center"
        style={{ top: '5cqw', gap: '2.2cqw' }}
      >
        <img
          src="/site/icon.png"
          alt=""
          className="rounded-[22%]"
          style={{ width: '10cqw', height: '10cqw' }}
        />
        <span
          className="font-bold text-white"
          style={{
            fontSize: '5.6cqw',
            letterSpacing: '-0.01em',
            textShadow: '0 1px 6px rgba(0,0,0,.45)',
          }}
        >
          Percho
        </span>
      </div>
      <div
        className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center font-extrabold"
        style={{
          fontSize: '28cqw',
          letterSpacing: '-0.02em',
          color: 'rgba(255,255,255,.36)',
          textShadow: '0 2px 12px rgba(0,0,0,.22)',
        }}
      >
        Percho
      </div>
    </div>
  );
}
