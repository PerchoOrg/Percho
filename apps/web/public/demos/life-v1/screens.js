// Each view uses a 390-point artboard. The feed adapts to the viewport height.
const green = '#0e4534',
  ink = '#15241e',
  gray = '#617069',
  line = '#e1e7e2',
  white = '#fff';
const en = typeof location !== 'undefined' && location.search.includes('en');
const t = (zh, eng) => (en ? eng : zh);
const places = [
  {
    name: 'St Ives',
    city: 'Johns Creek, GA',
    film: 'ives',
    price: '$1.18M',
    hoa: '$185',
    drive: 24,
    photos: [
      '03-aerial',
      '04-terrace-garden',
      '09-fairway',
      '07-pool-deck',
      '02-clubhouse-dusk',
    ].map((f) => '../spotlight-test-st-ives/StIves-' + f + '.jpg'),
    tagline: t('暮色落在水面上，会所的灯亮了。', 'Quiet fairways and evenings on the terrace.'),
    story: t(
      ['周六清早去打几杆，午后在露台找张桌子。', '傍晚沿着树荫走，回家时天色刚好暗下来。'],
      [
        'Start with a round of golf. Linger over lunch',
        'on the terrace, then take the long way home.',
      ],
    ),
    captions: t(
      ['社区鸟瞰', '花园露台', '高尔夫球场', '泳池', '夜幕下的会所'],
      ['From above', 'The terrace', 'Golf course', 'Pool', 'Clubhouse at dusk'],
    ),
  },
  {
    name: 'Laurel Springs',
    city: 'Suwanee, GA',
    film: 'laurel',
    price: '$980K',
    hoa: '$145',
    drive: 36,
    photos: [
      'NoLocation-LaurelSprings-aerial-sunset',
      'LaurelSprings-03-pond-fairway',
      'LaurelSprings-04-homes-on-course',
      'NoLocation-LaurelSprings-pool',
      'LaurelSprings-02-cart-path',
    ].map((f) => '../spotlight-test-laurel-springs/' + f + '.jpg'),
    tagline: t('球道穿过树林，家就在湖畔。', 'Wooded lanes, open greens and pond views.'),
    story: t(
      ['穿过林间小路，水面在球道尽头露出来。', '到了下午，最热闹的地方就换成了泳池。'],
      [
        'Follow a wooded lane to the pond beyond',
        'the green. By afternoon, life shifts to the pool.',
      ],
    ),
    captions: t(
      ['社区鸟瞰', '湖边球道', '球场边的家', '泳池', '林间小路'],
      ['From above', 'By the pond', 'Along the green', 'Pool', 'Wooded path'],
    ),
  },
];
const paths = {
  pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  heart: 'M12 21S2 15 2 8.6C2 2.8 9 1.5 12 6c3-4.5 10-3.2 10 2.6C22 15 12 21 12 21Z',
  next: 'M5 12h14m-6-6 6 6-6 6',
  back: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  pause: 'M7 5h3v14H7zM15 5h3v14h-3z',
  play: 'M7 4l13 8-13 8z',
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
  compass: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M16 8l-2.5 5.5L8 16l2.5-5.5Z',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0 M16 16l5 5',
  compare: 'M9 4H4a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5z M15 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5z',
  swap: 'M3 8h17l-4-4M21 16H4l4 4',
  more: 'M5 12h.1M12 12h.1M19 12h.1',
  close: 'M5 5l14 14M19 5L5 19',
  photos: 'M5 4h15v13H5z M2 8v12h15M6 15l5-5 3 3 2-2 4 4M16 8h.2',
  sun: 'M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  sparkle: 'M10 4Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 4ZM19 1v6m-3-3h6',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 6v6l4 2',
  house: 'M2 11l10-9 10 9M5 9v12h14V9M10 21v-7h4v7',
  book: 'M2 5q5-2 10 1 5-3 10-1v14q-5-2-10 1-5-3-10-1z M12 6v14',
};
const sans = 'Helvetica Neue, Arial, PingFang SC, sans-serif',
  serif = 'Georgia, Times New Roman, serif';
function txt(x, y, s, size = 15, c = ink, w = 400, a = 'start', font = sans, space = 0) {
  return (
    '<text x="' +
    x +
    '" y="' +
    y +
    '" font-family="' +
    font +
    '" letter-spacing="' +
    space +
    '" font-size="' +
    size +
    '" fill="' +
    c +
    '" font-weight="' +
    w +
    '" text-anchor="' +
    a +
    '">' +
    s +
    '</text>'
  );
}
const mid = (x, y, s, size, c, w, font) => txt(x, y, s, size, c, w, 'middle', font);
const rect = (x, y, w, h, r, c) =>
  '<rect x="' +
  x +
  '" y="' +
  y +
  '" width="' +
  w +
  '" height="' +
  h +
  '" rx="' +
  r +
  '" fill="' +
  c +
  '"/>';
const rule = (y, x = 22, w = 346) => rect(x, y, w, 1, 0, line);
const icon = (key, x, y, d = 22, c = ink, fill = 'none') =>
  '<path transform="translate(' +
  (x - d / 2) +
  ' ' +
  (y - d / 2) +
  ') scale(' +
  d / 24 +
  ')" d="' +
  paths[key] +
  '" stroke="' +
  c +
  '" stroke-width="' +
  (key === 'more' ? 3.8 : 1.8) +
  '" fill="' +
  fill +
  '" stroke-linecap="round" stroke-linejoin="round"/>';
const hit = (key, label, x, y, w, h, content) =>
  '<g role="button" tabindex="0" data-action="' +
  key +
  '" aria-label="' +
  label +
  '">' +
  rect(x, y, w, h, 0, 'transparent') +
  content +
  '</g>';
const circle = (key, label, i, x, y, dark = false, active = false) =>
  hit(
    key,
    label,
    x - 23,
    y - 23,
    46,
    46,
    '<g opacity="' +
      (dark ? 0.46 : 0.96) +
      '">' +
      rect(x - 20, y - 20, 40, 40, 20, dark ? '#10211c' : white) +
      '</g>' +
      icon(i, x, y, 21, dark ? white : green, active ? (dark ? white : green) : 'none'),
  );
let seq = 0;
function photo(f, x, y, w, h, r = 0) {
  const id = 'pic' + seq++;
  return (
    '<clipPath id="' +
    id +
    '">' +
    rect(x, y, w, h, r, white) +
    '</clipPath><image xlink:href="' +
    f +
    '" x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" preserveAspectRatio="xMidYMid slice" clip-path="url(#' +
    id +
    ')"/>'
  );
}
function svg(body, h = 820, cl = '') {
  return (
    '<svg class="' +
    cl +
    '" viewBox="0 0 390 ' +
    h +
    '" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">' +
    body +
    '</svg>'
  );
}
function gradient(name, stops, h, y = 0) {
  const id = name + seq++;
  return (
    '<defs><linearGradient id="' +
    id +
    '" x1="0" x2="0" y1="0" y2="1">' +
    stops
      .map(
        ([at, opacity]) =>
          '<stop offset="' + at + '" stop-color="#061611" stop-opacity="' + opacity + '"/>',
      )
      .join('') +
    '</linearGradient></defs>' +
    rect(0, y, 390, h, 0, 'url(#' + id + ')')
  );
}
const fav = (s, x, y, dark) =>
  circle(
    'save',
    s.saved[s.p] ? t('取消收藏', 'Unsave') : t('收藏', 'Save'),
    'heart',
    x,
    y,
    dark,
    s.saved[s.p],
  );
const pill = (key, title, y, c = green, fg = white) =>
  hit(
    key,
    title,
    22,
    y,
    346,
    52,
    rect(22, y, 346, 52, 26, c) +
      mid(195, y + 32, title, 16, fg, 600) +
      icon('next', 339, y + 26, 21, fg),
  );
const bottom = (key, title) => svg(rule(0, 0, 390) + pill(key, title, 13), 82, 'dock');
function nav(active, y) {
  return (
    rect(0, y, 390, 80, 0, white) +
    rule(y, 0, 390) +
    ['feed', 'search', 'saved', 'compare']
      .map((key, i) => {
        const c = active === key ? green : '#748079',
          x = 49 + i * 97.3,
          label = t(['发现', '搜索', '收藏', '对比'], ['Feed', 'Search', 'Saved', 'Compare'])[i];
        return hit(
          key,
          label,
          x - 48,
          y,
          96,
          74,
          icon(['compass', 'search', 'heart', 'compare'][i], x, y + 26, 23, c) +
            mid(x, y + 55, label, 12, c, active === key ? 700 : 400) +
            (active === key ? rect(x - 10, y, 20, 3, 1, green) : ''),
        );
      })
      .join('')
  );
}
function feed(s, poster = false) {
  const p = places[s.p],
    h = s.h - 80;
  let b = poster ? photo(p.film + '.jpg', 0, 0, 390, h) : '';
  b += gradient(
    'film',
    [
      [0, 0.44],
      [0.23, 0],
      [0.42, 0.03],
      [0.65, 0.68],
      [1, 0.96],
    ],
    h,
  );
  b +=
    txt(22, 52, 'Percho', 29, white, 400, 'start', 'DM, Georgia, serif', -1) +
    hit(
      'more',
      t('演示说明', 'Demo notes'),
      124,
      21,
      125,
      42,
      '<g opacity="0.48">' +
        rect(126, 28, 106, 28, 14, '#10211c') +
        '</g>' +
        mid(179, 47, t('演示 · 示例数据', 'Demo · Samples'), 12, white, 500),
    ) +
    fav(s, 302, 41, true) +
    circle('more', t('更多', 'More'), 'more', 350, 41, true);
  b += hit('play', t('播放或暂停', 'Play or pause'), 0, 76, 390, h - 376, '');
  b += icon('pin', 30, h - 272, 17, white) + txt(45, h - 267, p.city, 15, white, 500);
  b += txt(20, h - 207, p.name, s.p ? 47 : 59, white, 400, 'start', serif, -1.7);
  b += txt(23, h - 174, p.tagline, 15, white, 400);
  b += '<g opacity=".24">' + rect(23, h - 151, 344, 1, 0, white) + '</g>';
  const stats = [p.price, 'A+', p.drive + ' min'];
  b += stats
    .map(
      (v, i) =>
        txt([23, 167, 266][i], h - 116, v, 21, white, 600) +
        txt(
          [23, 167, 266][i],
          h - 94,
          t(['房价中位数', '学校评级', '到公司'], ['Median price', 'Schools', 'To work'])[i],
          13,
          '#d8e1de',
        ),
    )
    .join('');
  b += pill('detail', t('走进社区', 'Explore neighborhood'), h - 73, white, green);
  b += hit(
    'next',
    t('下一个社区', 'Next place'),
    315,
    h - 316,
    62,
    59,
    icon('up', 346, h - 289, 20, white) + mid(346, h - 266, t('下一站', 'Next'), 11, white, 500),
  );
  b +=
    hit(
      'play',
      t('播放或暂停', 'Play or pause'),
      9,
      h - 337,
      45,
      44,
      '<g class="playicon">' +
        icon(s.paused ? 'play' : 'pause', 30, h - 315, 16, white, white) +
        '</g>',
    ) +
    '<g opacity=".4">' +
    rect(51, h - 316, 316, 2, 1, white) +
    '</g><g class="progress">' +
    rect(51, h - 316, poster ? 114 : 0, 2, 1, white) +
    '</g>';
  return svg(b + nav('feed', h), s.h, 'film');
}
function detail(s) {
  const p = places[s.p];
  let b =
    photo(p.photos[0], 0, 0, 390, 304) +
    circle('back', t('返回', 'Back'), 'back', 40, 42) +
    fav(s, 350, 42, false);
  b += hit(
    'image0',
    t('相册', 'Gallery'),
    0,
    68,
    390,
    202,
    '<g opacity=".72">' +
      rect(298, 222, 70, 34, 17, '#13221c') +
      '</g>' +
      icon('photos', 318, 239, 17, white) +
      txt(335, 244, '1/5', 13, white, 600),
  );
  b +=
    rect(0, 273, 390, 92, 28, white) +
    txt(22, 333, p.name, 40, ink, 400, 'start', serif, -1.3) +
    icon('pin', 30, 359, 17, gray) +
    txt(45, 364, p.city, 15, gray);
  b +=
    rule(433, 0, 390) +
    t(['周末', '日常', '学校', '费用'], ['Weekends', 'Daily life', 'Schools', 'Costs'])
      .map((v, i) => {
        const x = [60, 158, 246, 331][i];
        return hit(
          'jump' + i,
          v,
          x - 43,
          381,
          86,
          55,
          mid(x, 416, v, 15, i ? gray : green, i ? 400 : 600) +
            (i ? '' : rect(x - 26, 431, 52, 3, 1, green)),
        );
      })
      .join('');
  b +=
    txt(22, 482, t('在这里过周末', 'Weekends here'), 24, ink, 600) +
    txt(22, 517, p.story[0], 15, gray) +
    txt(22, 542, p.story[1], 15, gray);
  b += [1, 2]
    .map((j, i) => {
      const x = i ? 226 : 22,
        w = i ? 142 : 194;
      return hit(
        'image' + j,
        p.captions[j],
        x,
        566,
        w,
        152,
        photo(p.photos[j], x, 566, w, 148, 16) +
          '<g opacity=".72">' +
          rect(x + 10, 672, en ? 110 : 98, 30, 15, '#10231b') +
          '</g>' +
          mid(x + (en ? 65 : 59), 692, p.captions[j], 13, white, 500),
      );
    })
    .join('');
  b += txt(22, 782, t('日常出行', 'Everyday trips'), 23, ink, 600);
  const groups = [
    [
      [t('开车到公司', 'Drive to work'), p.drive + ' min'],
      [t('超市', 'Groceries'), s.p ? '6 min' : '9 min'],
      [t('咖啡店', 'Coffee'), s.p ? '8 min' : '5 min'],
    ],
    [
      [t('小学评级', 'Elementary'), 'A+'],
      [t('初中评级', 'Middle school'), s.p ? 'A+' : 'A'],
      [t('高中评级', 'High school'), 'A+'],
    ],
    [
      [t('房价中位数', 'Median home price'), p.price],
      [t('每月物业费', 'Monthly HOA fee'), p.hoa],
    ],
  ];
  groups.forEach((group, i) => {
    const y = 782 + 240 * i;
    if (i)
      b += txt(
        22,
        y,
        i === 1 ? t('附近学校', 'Nearby schools') : t('住房费用', 'Housing costs'),
        23,
        ink,
        600,
      );
    group.forEach(([label, v], j) => {
      b +=
        txt(22, y + 48 + j * 52, label, 15, gray) +
        txt(368, y + 48 + j * 52, v, 17, green, 600, 'end') +
        rule(y + 66 + j * 52);
    });
  });
  b += mid(195, 1440, t('仅供演示 · 所有数字均为示例', 'Demo only · Sample figures'), 13, gray);
  return svg(b, 1550);
}
function compare(s) {
  const k = s.priority;
  let b =
    circle('back', t('返回', 'Back'), 'back', 35, 39) +
    mid(195, 46, t('社区对比', 'Compare'), 20, ink, 600) +
    circle('swap', t('交换位置', 'Swap places'), 'swap', 354, 39);
  const order = s.reverse ? [1, 0] : [0, 1];
  order.forEach((i, j) => {
    const p = places[i],
      x = 22 + 178 * j;
    b += hit(
      'open' + i,
      p.name,
      x,
      78,
      168,
      171,
      photo(p.photos[i ? 0 : 4], x, 78, 168, 104, 15) +
        txt(x, 211, p.name, 21, ink, 400, 'start', serif, -0.5) +
        txt(x, 234, p.city, 13, gray),
    );
  });
  const choices = t(['综合', '通勤优先', '预算优先'], ['Overview', 'Commute', 'Budget']);
  b +=
    rect(22, 258, 346, 44, 22, '#f0f3f0') +
    choices
      .map((v, i) =>
        hit(
          'priority' + i,
          v,
          22 + 114 * i,
          258,
          114,
          44,
          (i === k ? rect(26 + 114 * i, 262, 110, 36, 18, green) : '') +
            mid(81 + 114 * i, 285, v, 14, i === k ? white : gray, i === k ? 600 : 400),
        ),
      )
      .join('');
  const summaries = t(
    [
      ['St Ives 离公司更近，单程少开 12 分钟。', 'Laurel Springs 的房价中位数低 20 万美元。'],
      ['St Ives 单程省 12 分钟。每周去公司 5 天，', '来回能省下 2 小时。'],
      ['Laurel Springs 的房价中位数低 20 万美元，', '每月物业费也能少付 40 美元。'],
    ],
    [
      ['St Ives cuts 12 minutes off each drive.', 'Laurel Springs costs $200K less to buy.'],
      ['St Ives saves 12 minutes each way.', 'Five days a week adds up to 2 hours.'],
      ['Laurel Springs has a $200K lower median', 'price and saves $40 a month in HOA fees.'],
    ],
  )[k];
  b +=
    rect(22, 322, 346, 118, 17, '#eaf3ed') +
    icon('sparkle', 49, 349, 20, green) +
    txt(68, 355, t('两地的差别', 'The trade-off'), 16, green, 600) +
    txt(39, 389, summaries[0], 15, green) +
    txt(39, 415, summaries[1], 15, green);
  const rows = [
    [t('到公司', 'To work'), ['24 min', '36 min'], [0.667, 1], 0],
    [t('房价中位数', 'Median price'), ['$1.18M', '$980K'], [1, 0.83], 1],
    [t('月物业费', 'HOA / mo'), ['$185', '$145'], [1, 0.78], 1],
    [t('学校评级', 'Schools'), ['A+', 'A+'], [1, 1], -1],
    [t('到超市', 'Groceries'), ['9 min', '6 min'], [1, 0.667], 1],
    [t('到咖啡店', 'Coffee'), ['5 min', '8 min'], [0.625, 1], 0],
  ];
  const indexes = k === 2 ? [1, 2, 0, 3, 4, 5] : k === 1 ? [0, 4, 5, 1, 2, 3] : [0, 1, 2, 3, 4, 5];
  indexes.forEach((id, j) => {
    const [label, values, bars, best] = rows[id],
      y = 490 + j * 76;
    b += mid(195, y, label, 14, gray, 500);
    order.forEach((i, col) => {
      const c = i === best ? green : ink;
      b += txt(col ? 368 : 22, y, values[i], 19, c, 600, col ? 'end' : 'start');
      if (best !== -1) {
        const x = col ? 264 : 22,
          w = 104 * bars[i];
        b +=
          rect(x, y + 14, 104, 5, 2.5, '#edf0ee') +
          rect(x + (col ? 104 - w : 0), y + 14, w, 5, 2.5, i === best ? '#318361' : '#aab8af');
      }
    });
    if (j < 5) b += rule(y + 36);
  });
  b += mid(195, 938, t('仅供演示 · 所有数字均为示例', 'Demo only · Sample figures'), 13, gray);
  return svg(b, 1040);
}
function gallery(s) {
  const p = places[s.p],
    y = s.h / 2 - 150;
  return svg(
    rect(0, 0, 390, s.h, 0, '#0c1613') +
      circle('back', t('关闭', 'Close'), 'close', 40, 42, true) +
      mid(195, 49, p.name, 20, white, 400, serif) +
      photo(p.photos[s.image], 0, y, 390, 292) +
      mid(195, y + 336, p.captions[s.image], 19, white, 500) +
      circle('prevImg', 'Previous', 'back', 60, y + 390, true) +
      mid(195, y + 396, s.image + 1 + ' / 5', 16, white) +
      circle('nextImg', 'Next', 'right', 330, y + 390, true),
    s.h,
  );
}
function collection(s) {
  const search = s.page === 'search',
    title = search ? t('搜索社区', 'Search') : t('我的收藏', 'Saved');
  let b = txt(22, 64, title, 30, ink, 600);
  if (search) b += rect(22, 90, 346, 50, 20, '#eff2ef') + icon('search', 48, 115, 20, gray);
  let y = search ? 168 : 110;
  places.forEach((p, i) => {
    if (
      search
        ? ![p.name, p.city].join(' ').toLowerCase().includes(s.filter.toLowerCase())
        : !s.saved[i]
    )
      return;
    b += hit(
      'open' + i,
      p.name,
      22,
      y,
      346,
      135,
      photo(p.photos[0], 22, y, 117, 116, 13) +
        txt(156, y + 33, p.name, 21, ink, 400, 'start', serif) +
        txt(156, y + 60, p.city, 14, gray) +
        txt(156, y + 92, p.price, 16, green, 600) +
        icon('right', 353, y + 58, 19, gray),
    );
    y += 148;
  });
  if (y < 180)
    b += mid(
      195,
      260,
      search
        ? t('没有找到社区', 'No results')
        : t('点爱心，把喜欢的社区留在这里', 'Tap the heart to save a neighborhood.'),
      15,
      gray,
    );
  if (s.saved.every(Boolean) && !search)
    b += pill('compare', t('对比两个社区', 'Compare places'), y + 8);
  return svg(b + nav(s.page, s.h - 80), s.h);
}
