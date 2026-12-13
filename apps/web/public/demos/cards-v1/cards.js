// All four compositions use the same content, controls and 390-point scale.
const variants = t(
  ['精致卡片', '悬浮信息卡', '杂志式卡片', '动态卡片'],
  ['Refined', 'Floating', 'Editorial', 'Adaptive'],
);
const letters = 'ABCD';
paths.expand = 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6';
const explore = t('走进社区', 'Explore');
const openHomes = t('看房源', 'Homes');
const summary = t('查看社区详情', 'Open neighborhood');
function bounds(s) {
  const base = s.h - 80;
  if (s.full) return [0, 0, 390, s.h, 0];
  return [
    [16, 162, 358, base - 242, 21],
    [0, 0, 390, base, 0],
    [0, 133, 390, base - 286, 0],
    [12, 117, 366, base - 129, 24],
  ][s.variant];
}
function figures(s, y, compact = false, editorial = false) {
  const p = places[s.p],
    values = [p.price, 'A+', p.drive + ' min'];
  const labels = t(['房价中位数', '学校评级', '到公司'], ['Median price', 'Schools', 'To work']);
  return values
    .map((v, i) => {
      const x = (compact ? [85, 195, 304] : [73, 197, 317])[i];
      return (
        mid(
          x,
          y,
          v,
          editorial ? 25 : compact ? 20 : 22,
          editorial ? ink : green,
          editorial ? 400 : 600,
          editorial ? serif : sans,
        ) +
        mid(x, y + 22, labels[i], 13, gray, 400) +
        (i ? rect(139 + (i - 1) * 112, y - 13, 1, 32, 0, line) : '')
      );
    })
    .join('');
}
function caption(s) {
  return s.p ? t('林间球道', 'Wooded fairways') : t('夜幕下的会所', 'Clubhouse at dusk');
}
function movie(s, still) {
  const [x, y, w, h, r] = bounds(s),
    p = places[s.p],
    bottom = y + h;
  const float = s.variant === 1 && !s.full,
    adaptive = s.variant === 3 && !s.full,
    mag = s.variant === 2 && !s.full;
  const edge = bottom - (float ? 199 : adaptive ? 18 : s.full ? 28 : 15);
  const id = 'clip' + seq++;
  let b =
    '<clipPath id="' +
    id +
    '">' +
    rect(x, y, w, h, r, white) +
    '</clipPath><g clip-path="url(#' +
    id +
    ')">';
  if (still) b += photo('../life-v1/' + p.film + '.jpg', x, y, w, h, r);
  const shadeHeight = float ? 145 : s.full ? 196 : 126;
  b += gradient(
    'shade',
    [
      [0, 0],
      [0.53, 0.44],
      [1, 0.79],
    ],
    shadeHeight,
    edge + 15 - shadeHeight,
  );
  if (float)
    b += gradient(
      'under',
      [
        [0, 0.79],
        [1, 0.28],
      ],
      184,
      bottom - 184,
    );
  if (float || s.full)
    b += gradient(
      'sky',
      [
        [0, 0.54],
        [1, 0],
      ],
      120,
    );
  b += '</g>';
  const label = t('播放或暂停', 'Play or pause');
  b += hit('play', label, x, y, w, h, '');
  const left = x + 20;
  const width = w - 40;
  b +=
    '<g pointer-events="none"><g opacity=".4">' +
    rect(left, edge - 2, width, 2, 1, white) +
    '</g>' +
    '<g class="progress" data-width="' +
    width +
    '">' +
    rect(left, edge - 2, width * (s.progress ?? 0.32), 2, 1, white) +
    '</g></g>';
  const by = edge - 30;
  b += hit(
    'play',
    label,
    left - 14,
    by - 22,
    44,
    44,
    '<g class="playicon" transform="translate(' +
      (left + 9) +
      ' ' +
      by +
      ')">' +
      icon(s.paused ? 'play' : 'pause', 0, 0, 16, white, white) +
      '</g>',
  );
  if (mag) {
    b += hit(
      'image0',
      t('相册', 'Photos'),
      left + 30,
      by - 21,
      290,
      42,
      txt(left + 37, by + 6, caption(s), 18, white, 500) +
        icon('photos', 340, by, 19, white) +
        txt(355, by + 5, '5', 13, white, 600),
    );
  } else {
    b += hit(
      'image0',
      t('查看照片', 'View photos'),
      left + 26,
      by - 20,
      172,
      40,
      txt(left + 31, by + 5, caption(s), 15, white, 500) +
        icon('right', left + (en ? (s.p ? 166 : 177) : s.p ? 105 : 131), by, 14, white),
    );
  }
  if (adaptive || s.full) {
    b += hit(
      'detail',
      summary,
      x + w - 133,
      by - 22,
      117,
      44,
      rect(x + w - 131, by - 20, 112, 40, 20, white) +
        mid(x + w - 86, by + 5, explore, 14, green, 600) +
        icon('next', x + w - 40, by, 17, green),
    );
  }
  return b;
}
function card(s, still = false) {
  const p = places[s.p],
    end = s.h - 80;
  let b = movie(s, still);
  if (s.full) {
    b +=
      circle('expand', t('收起', 'Close'), 'close', 41, 42, true) +
      fav(s, 349, 42, true) +
      txt(22, s.h - 97, p.name, 35, white, 500, 'start', serif);
    return svg(b, s.h);
  }
  if (s.variant === 0) {
    b +=
      hit(
        'detail',
        summary,
        16,
        14,
        296,
        75,
        txt(22, 48, p.name, 32, ink, 700, 'start', sans, -1) +
          icon('pin', 30, 72, 16, gray) +
          txt(44, 77, p.city, 15, gray),
      ) +
      fav(s, 345, 47, false) +
      figures(s, 117);
    b += hit(
      'homes',
      openHomes,
      16,
      end - 66,
      129,
      51,
      rect(16, end - 66, 129, 51, 16, '#ecf3ef') +
        icon('house', 49, end - 41, 19, green) +
        mid(95, end - 35, openHomes, 15, green, 600),
    );
    b += hit(
      'detail',
      summary,
      155,
      end - 66,
      219,
      51,
      rect(155, end - 66, 219, 51, 16, green) +
        mid(253, end - 35, explore, 16, white, 600) +
        icon('next', 337, end - 41, 21, white),
    );
  } else if (s.variant === 1) {
    b +=
      txt(22, 53, 'Percho', 30, white, 400, 'start', 'DM, Georgia, serif', -1) +
      fav(s, 348, 43, true);
    const top = end - 182;
    b += hit(
      'detail',
      summary,
      16,
      top,
      358,
      166,
      rect(16, top, 358, 166, 26, white) +
        rect(173, top + 10, 44, 4, 2, '#d4ddd8') +
        txt(37, top + 53, p.name, 28, ink, 600, 'start', sans, -0.8) +
        txt(38, top + 77, p.city, 15, gray) +
        rect(311, top + 29, 42, 42, 21, green) +
        icon('up', 332, top + 50, 22, white) +
        rule(top + 92, 37, 316) +
        figures(s, top + 125, true),
    );
  } else if (s.variant === 2) {
    b +=
      txt(20, 31, 'NEIGHBORHOOD', 11, green, 600, 'start', sans, 2) +
      txt(187, 31, '0' + (s.p + 1), 14, green, 400, 'end', serif) +
      fav(s, 348, 39, false) +
      hit(
        'detail',
        summary,
        17,
        36,
        302,
        90,
        txt(18, 84, p.name, s.p ? 42 : 50, ink, 400, 'start', serif, -1.6) +
          txt(22, 112, p.city, 16, gray, 400, 'start', serif),
      );
    b += figures(s, end - 109, false, true) + rule(end - 66, 22, 346);
    b += hit(
      'detail',
      summary,
      19,
      end - 64,
      352,
      60,
      txt(22, end - 26, t('探索 ' + p.name, 'Explore ' + p.name), 20, green, 500, 'start', serif) +
        icon('next', 353, end - 33, 27, green),
    );
  } else {
    b +=
      hit(
        'detail',
        summary,
        12,
        6,
        290,
        54,
        txt(18, 38, p.name, s.p ? 21 : 26, ink, 700, 'start', sans, -0.6) +
          txt(s.p ? 178 : 111, 37, p.city, 13, gray),
      ) + fav(s, 353, 30, false);
    b += figures(s, 75) + circle('expand', t('全屏', 'Expand'), 'expand', 340, 154, true);
  }
  return svg(b + nav('feed', end), s.h);
}
function homes(s) {
  const p = places[s.p];
  const listings = s.p
    ? [
        ['$915K', 4, 3],
        ['$1.08M', 5, 4],
      ]
    : [
        ['$1.05M', 4, 3],
        ['$1.32M', 5, 4],
      ];
  let b =
    circle('back', t('返回', 'Back'), 'back', 32, 39) + mid(195, 46, p.name, 23, ink, 500, serif);
  b +=
    photo(p.photos[0], 16, 82, 358, 180, 18) +
    txt(22, 306, t('在售房源示例', 'Sample homes'), 22, ink, 600);
  listings.forEach(([amount, beds, baths], i) => {
    const y = 365 + 90 * i;
    b +=
      icon('house', 36, y - 6, 22, green) +
      txt(62, y, amount, 21, green, 600) +
      txt(
        364,
        y,
        t(beds + ' 卧 · ' + baths + ' 卫', beds + ' beds · ' + baths + ' baths'),
        16,
        gray,
        400,
        'end',
      ) +
      rule(y + 35);
  });
  b +=
    mid(
      195,
      531,
      t('社区实景图 · 房源为虚构示例', 'Community photo · Fictional listings'),
      14,
      gray,
    ) + pill('detail', explore, 566);
  return svg(b, 650);
}
