/**
 * The words of an agent's Community Picks as its client reads them, in the
 * five languages of the app (phase1134; owner, 2026-12-22: 「多语言支持最主要的
 * 用途是分享community picks的网页版可以切换语言」). It takes back his
 * 「不要中文 全英文就好」 of 2026-12-19 on these pages (phase1063.27).
 *
 * The lines the server words — the letter, the conditions, a card's figures —
 * are put in the page's language before they get here (`lib/picks/say.ts`).
 * What stays as it is in every language: the names of places, what the agent
 * and the client wrote themselves, and the FMLS lines and notice. Pure.
 */
import type { Lang } from '@percho/shared/lang';
import type { PassReason } from '@percho/shared/picks';

/** Which language was chosen on the page, kept for the next visit. */
export const LANG_COOKIE = 'percho-lang';

const EN = {
  language: 'Language',
  text: 'Text',
  call: 'Call',
  email: 'Email',
  closed: (agent: string) => `This list was closed by ${agent}.`,
  seeMap: (n: number) => `See all ${n} on a map`,
  exploreCommunity: 'Explore this neighborhood',
  exploreCity: 'Explore this city',
  /** A film's length as a player shows it: "1:02". */
  filmLength: (seconds: number) => {
    const s = Math.round(seconds);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  },
  medianPrice: 'median price',
  homesFit: (n: number, fresh: number) =>
    fresh > 0
      ? `${n} for sale that fit · ${fresh} new`
      : `${n} ${n === 1 ? 'home' : 'homes'} for sale that ${n === 1 ? 'fits' : 'fit'}`,
  noHomesFit: 'No homes for sale that fit right now',
  moreOutside: (n: number) => `${n} more for sale here outside your search`,
  homesInBudget: (n: number, fresh: number) =>
    fresh > 0
      ? `${n} for sale in your budget · ${fresh} new`
      : `${n} ${n === 1 ? 'home' : 'homes'} for sale in your budget`,
  noHomesInBudget: 'No homes for sale in your budget right now',
  moreOutsideBudget: (n: number) => `${n} more for sale here outside your budget`,
  priceOnRequest: 'Price on request',
  beds: (n: number) => `${n} bd`,
  baths: (n: number) => `${n} ba`,
  sqft: (n: string) => `${n} sq ft`,
  built: (year: number) => `built ${year}`,
  isNew: 'NEW',
  newBuild: 'New build',
  updated: 'Updated',
  like: 'Like',
  maybe: 'Maybe',
  pass: 'Not for us',
  note: 'Note',
  notePlaceholder: (place: string) => `A note for your agent about ${place}`,
  saveNote: 'Save note',
  passReason: {
    far: 'Too far',
    old: 'Homes too old',
    price: 'Over budget',
    style: 'Not our style',
    other: 'Something else',
  } as Record<PassReason, string>,
  nearby: 'Nearby',
  highlights: 'Highlights',
  more: 'More ›',
  less: 'Less',
  map: 'Map',
  tools: 'Tools',
  loadFailed: 'That didn’t load. Tap to try again.',
  noTools: 'No tools for this place.',
  mapFailed: 'The map could not load.',
  shortlist: 'Your shortlist',
  shortlistEmpty: (agent: string) =>
    `Tap Like, Maybe or Not for us on the communities above, then send them to ${agent}.`,
  shortlistCount: (liked: number, maybe: number, passed: number) =>
    `${liked} liked · ${maybe} maybe · ${passed} not for us`,
  sentTo: (agent: string) => `Sent to ${agent}`,
  send: (agent: string) => `Send my shortlist to ${agent}`,
  sendChanges: (agent: string) => `Send my changes to ${agent}`,
  sendFailed: 'That didn’t go through. Please try again.',
  follow: (n: number) => `Follow ${n === 1 ? 'this community' : `these ${n} communities`}`,
  followLine: (agent: string) =>
    `Get an email when a home that fits lists here. ${agent} still sends you picks too.`,
  followDone: 'Done. We’ll email you when a home that fits lists here.',
  followLineBudget: (agent: string) =>
    `Get an email when a home lists in your budget. ${agent} still sends you picks too.`,
  followDoneBudget: 'Done. We’ll email you when a home lists in your budget here.',
  yourEmail: 'Your email',
  followButton: 'Follow',
};

export type Words = typeof EN;

const ZH: Words = {
  language: '语言',
  text: '短信',
  call: '电话',
  email: '邮件',
  closed: (agent) => `${agent} 已经关闭了这份列表。`,
  seeMap: (n) => `在地图上看全部 ${n} 个`,
  exploreCommunity: '看看这个小区',
  exploreCity: '看看这个城市',
  filmLength: EN.filmLength,
  medianPrice: '中位房价',
  homesFit: (n, fresh) => `${n} 套符合条件的在售房${fresh > 0 ? ` · ${fresh} 套新上` : ''}`,
  noHomesFit: '目前没有符合条件的在售房',
  moreOutside: (n) => `这里还有 ${n} 套在售，不在你的条件内`,
  homesInBudget: (n, fresh) => `${n} 套预算内的在售房${fresh > 0 ? ` · ${fresh} 套新上` : ''}`,
  noHomesInBudget: '目前没有预算内的在售房',
  moreOutsideBudget: (n) => `这里还有 ${n} 套在售，不在你的预算内`,
  priceOnRequest: '价格面议',
  beds: (n) => `${n} 卧`,
  baths: (n) => `${n} 卫`,
  sqft: (n) => `${n} 平方尺`,
  built: (year) => `${year} 年建`,
  isNew: '新上',
  newBuild: '新房',
  updated: '翻新',
  like: '喜欢',
  maybe: '再看看',
  pass: '不合适',
  note: '留言',
  notePlaceholder: (place) => `给经纪人留言：关于 ${place}`,
  saveNote: '保存留言',
  passReason: {
    far: '太远',
    old: '房子太旧',
    price: '超预算',
    style: '不是我们喜欢的风格',
    other: '其他原因',
  },
  nearby: '附近',
  highlights: '亮点',
  more: '更多 ›',
  less: '收起',
  map: '地图',
  tools: '工具',
  loadFailed: '没有加载出来，点一下重试。',
  noTools: '这里还没有工具。',
  mapFailed: '地图没有加载出来。',
  shortlist: '你的选择',
  shortlistEmpty: (agent) => `在上面的小区点「喜欢」「再看看」或「不合适」，再发给 ${agent}。`,
  shortlistCount: (liked, maybe, passed) =>
    `${liked} 个喜欢 · ${maybe} 个再看看 · ${passed} 个不合适`,
  sentTo: (agent) => `已发给 ${agent}`,
  send: (agent) => `把我的选择发给 ${agent}`,
  sendChanges: (agent) => `把改动发给 ${agent}`,
  sendFailed: '没有发出去，请再试一次。',
  follow: (n) => (n === 1 ? '关注这个小区' : `关注这 ${n} 个小区`),
  followLine: (agent) => `这里有符合条件的房子上市时，发邮件告诉你。${agent} 也会继续给你推荐。`,
  followDone: '好了。这里有符合条件的房子上市时，我们会发邮件给你。',
  followLineBudget: (agent) => `有预算内的房子上市时，发邮件告诉你。${agent} 也会继续给你推荐。`,
  followDoneBudget: '好了。这里有预算内的房子上市时，我们会发邮件给你。',
  yourEmail: '你的邮箱',
  followButton: '关注',
};

const KO: Words = {
  language: '언어',
  text: '문자',
  call: '전화',
  email: '이메일',
  closed: (agent) => `${agent}님이 이 목록을 닫았어요.`,
  seeMap: (n) => `지도에서 ${n}곳 모두 보기`,
  exploreCommunity: '이 커뮤니티 둘러보기',
  exploreCity: '이 도시 둘러보기',
  filmLength: EN.filmLength,
  medianPrice: '중간 집값',
  homesFit: (n, fresh) => `조건에 맞는 매물 ${n}개${fresh > 0 ? ` · 신규 ${fresh}개` : ''}`,
  noHomesFit: '지금은 조건에 맞는 매물이 없어요',
  moreOutside: (n) => `조건 밖의 매물이 ${n}개 더 있어요`,
  homesInBudget: (n, fresh) => `예산에 맞는 매물 ${n}개${fresh > 0 ? ` · 신규 ${fresh}개` : ''}`,
  noHomesInBudget: '지금은 예산에 맞는 매물이 없어요',
  moreOutsideBudget: (n) => `예산 밖의 매물이 ${n}개 더 있어요`,
  priceOnRequest: '가격 문의',
  beds: (n) => `침실 ${n}`,
  baths: (n) => `욕실 ${n}`,
  sqft: (n) => `${n} sqft`,
  built: (year) => `${year}년 준공`,
  isNew: '신규',
  newBuild: '신축',
  updated: '리모델링',
  like: '좋아요',
  maybe: '고민 중',
  pass: '안 맞아요',
  note: '메모',
  notePlaceholder: (place) => `${place}에 대해 에이전트에게 남길 메모`,
  saveNote: '메모 저장',
  passReason: {
    far: '너무 멀어요',
    old: '집이 오래됐어요',
    price: '예산 초과',
    style: '스타일이 안 맞아요',
    other: '다른 이유',
  },
  nearby: '주변',
  highlights: '하이라이트',
  more: '더 보기 ›',
  less: '접기',
  map: '지도',
  tools: '도구',
  loadFailed: '불러오지 못했어요. 눌러서 다시 시도하세요.',
  noTools: '아직 도구가 없어요.',
  mapFailed: '지도를 불러오지 못했어요.',
  shortlist: '내가 고른 곳',
  shortlistEmpty: (agent) =>
    `위 커뮤니티에서 ‘좋아요’, ‘고민 중’, ‘안 맞아요’를 누른 뒤 ${agent}님에게 보내세요.`,
  shortlistCount: (liked, maybe, passed) =>
    `좋아요 ${liked} · 고민 중 ${maybe} · 안 맞아요 ${passed}`,
  sentTo: (agent) => `${agent}님에게 보냈어요`,
  send: (agent) => `${agent}님에게 내가 고른 곳 보내기`,
  sendChanges: (agent) => `${agent}님에게 바뀐 내용 보내기`,
  sendFailed: '보내지 못했어요. 다시 시도해 주세요.',
  follow: (n) => (n === 1 ? '이 커뮤니티 팔로우' : `이 커뮤니티 ${n}곳 팔로우`),
  followLine: (agent) =>
    `조건에 맞는 매물이 나오면 이메일로 알려드려요. ${agent}님도 계속 추천을 보내드려요.`,
  followDone: '완료됐어요. 조건에 맞는 매물이 나오면 이메일로 알려드릴게요.',
  followLineBudget: (agent) =>
    `예산에 맞는 매물이 나오면 이메일로 알려드려요. ${agent}님도 계속 추천을 보내드려요.`,
  followDoneBudget: '완료됐어요. 예산에 맞는 매물이 나오면 이메일로 알려드릴게요.',
  yourEmail: '이메일 주소',
  followButton: '팔로우',
};

const ES: Words = {
  language: 'Idioma',
  text: 'Mensaje',
  call: 'Llamar',
  email: 'Correo',
  closed: (agent) => `${agent} cerró esta lista.`,
  seeMap: (n) => `Ver los ${n} en el mapa`,
  exploreCommunity: 'Explorar esta comunidad',
  exploreCity: 'Explorar esta ciudad',
  filmLength: EN.filmLength,
  medianPrice: 'precio típico',
  homesFit: (n, fresh) =>
    fresh > 0
      ? `${n} en venta que ${n === 1 ? 'encaja' : 'encajan'} · ${fresh} ${fresh === 1 ? 'nueva' : 'nuevas'}`
      : `${n} ${n === 1 ? 'casa' : 'casas'} en venta que ${n === 1 ? 'encaja' : 'encajan'}`,
  noHomesFit: 'Por ahora no hay casas en venta que encajen',
  moreOutside: (n) => `${n} más en venta aquí, fuera de tu búsqueda`,
  homesInBudget: (n, fresh) =>
    fresh > 0
      ? `${n} en venta en tu presupuesto · ${fresh} ${fresh === 1 ? 'nueva' : 'nuevas'}`
      : `${n} ${n === 1 ? 'casa' : 'casas'} en venta en tu presupuesto`,
  noHomesInBudget: 'Por ahora no hay casas en venta en tu presupuesto',
  moreOutsideBudget: (n) => `${n} más en venta aquí, fuera de tu presupuesto`,
  priceOnRequest: 'Precio a consultar',
  beds: (n) => `${n} hab.`,
  baths: (n) => `${n} ${n === 1 ? 'baño' : 'baños'}`,
  sqft: (n) => `${n} pies²`,
  built: (year) => `de ${year}`,
  isNew: 'NUEVA',
  newBuild: 'Obra nueva',
  updated: 'Renovada',
  like: 'Me gusta',
  maybe: 'Quizás',
  pass: 'Descartar',
  note: 'Nota',
  notePlaceholder: (place) => `Una nota para tu agente sobre ${place}`,
  saveNote: 'Guardar nota',
  passReason: {
    far: 'Muy lejos',
    old: 'Casas muy viejas',
    price: 'Fuera de presupuesto',
    style: 'No es nuestro estilo',
    other: 'Otra razón',
  },
  nearby: 'Cerca',
  highlights: 'Lo mejor',
  more: 'Más ›',
  less: 'Menos',
  map: 'Mapa',
  tools: 'Herramientas',
  loadFailed: 'No se pudo cargar. Toca para intentar de nuevo.',
  noTools: 'Aún no hay herramientas para este lugar.',
  mapFailed: 'No se pudo cargar el mapa.',
  shortlist: 'Tu selección',
  shortlistEmpty: (agent) =>
    `Toca Me gusta, Quizás o Descartar en las comunidades de arriba y envíaselas a ${agent}.`,
  shortlistCount: (liked, maybe, passed) =>
    `${liked} me gusta · ${maybe} quizás · ${passed} ${passed === 1 ? 'descartada' : 'descartadas'}`,
  sentTo: (agent) => `Enviado a ${agent}`,
  send: (agent) => `Enviar mi selección a ${agent}`,
  sendChanges: (agent) => `Enviar mis cambios a ${agent}`,
  sendFailed: 'No se pudo enviar. Inténtalo de nuevo.',
  follow: (n) => (n === 1 ? 'Seguir esta comunidad' : `Seguir estas ${n} comunidades`),
  followLine: (agent) =>
    `Recibe un correo cuando salga a la venta una casa que encaje. ${agent} también te seguirá enviando opciones.`,
  followDone: 'Listo. Te escribiremos cuando salga a la venta aquí una casa que encaje.',
  followLineBudget: (agent) =>
    `Recibe un correo cuando salga a la venta una casa en tu presupuesto. ${agent} también te seguirá enviando opciones.`,
  followDoneBudget:
    'Listo. Te escribiremos cuando salga a la venta aquí una casa en tu presupuesto.',
  yourEmail: 'Tu correo',
  followButton: 'Seguir',
};

const VI: Words = {
  language: 'Ngôn ngữ',
  text: 'Nhắn tin',
  call: 'Gọi',
  email: 'Email',
  closed: (agent) => `${agent} đã đóng danh sách này.`,
  seeMap: (n) => `Xem cả ${n} nơi trên bản đồ`,
  exploreCommunity: 'Khám phá khu dân cư này',
  exploreCity: 'Khám phá thành phố này',
  filmLength: EN.filmLength,
  medianPrice: 'giá trung vị',
  homesFit: (n, fresh) => `${n} nhà đang bán phù hợp${fresh > 0 ? ` · ${fresh} mới đăng` : ''}`,
  noHomesFit: 'Hiện chưa có nhà đang bán phù hợp',
  moreOutside: (n) => `Còn ${n} nhà đang bán ở đây ngoài tiêu chí của bạn`,
  homesInBudget: (n, fresh) =>
    `${n} nhà đang bán trong ngân sách${fresh > 0 ? ` · ${fresh} mới đăng` : ''}`,
  noHomesInBudget: 'Hiện chưa có nhà đang bán trong ngân sách của bạn',
  moreOutsideBudget: (n) => `Còn ${n} nhà đang bán ở đây ngoài ngân sách của bạn`,
  priceOnRequest: 'Liên hệ để biết giá',
  beds: (n) => `${n} PN`,
  baths: (n) => `${n} PT`,
  sqft: (n) => `${n} sqft`,
  built: (year) => `xây ${year}`,
  isNew: 'MỚI',
  newBuild: 'Nhà mới xây',
  updated: 'Đã sửa mới',
  like: 'Thích',
  maybe: 'Có thể',
  pass: 'Không hợp',
  note: 'Ghi chú',
  notePlaceholder: (place) => `Ghi chú cho agent của bạn về ${place}`,
  saveNote: 'Lưu ghi chú',
  passReason: {
    far: 'Quá xa',
    old: 'Nhà quá cũ',
    price: 'Vượt ngân sách',
    style: 'Không hợp phong cách',
    other: 'Lý do khác',
  },
  nearby: 'Gần đây',
  highlights: 'Nổi bật',
  more: 'Thêm ›',
  less: 'Thu gọn',
  map: 'Bản đồ',
  tools: 'Công cụ',
  loadFailed: 'Không tải được. Chạm để thử lại.',
  noTools: 'Chưa có công cụ cho nơi này.',
  mapFailed: 'Không tải được bản đồ.',
  shortlist: 'Danh sách của bạn',
  shortlistEmpty: (agent) =>
    `Chạm Thích, Có thể hoặc Không hợp ở các khu phía trên, rồi gửi cho ${agent}.`,
  shortlistCount: (liked, maybe, passed) =>
    `${liked} thích · ${maybe} có thể · ${passed} không hợp`,
  sentTo: (agent) => `Đã gửi cho ${agent}`,
  send: (agent) => `Gửi danh sách của tôi cho ${agent}`,
  sendChanges: (agent) => `Gửi thay đổi cho ${agent}`,
  sendFailed: 'Chưa gửi được. Vui lòng thử lại.',
  follow: (n) => (n === 1 ? 'Theo dõi khu này' : `Theo dõi ${n} khu này`),
  followLine: (agent) =>
    `Nhận email khi có nhà phù hợp được rao bán ở đây. ${agent} vẫn sẽ gửi thêm gợi ý cho bạn.`,
  followDone: 'Xong. Chúng tôi sẽ gửi email khi có nhà phù hợp được rao bán ở đây.',
  followLineBudget: (agent) =>
    `Nhận email khi có nhà trong ngân sách được rao bán. ${agent} vẫn sẽ gửi thêm gợi ý cho bạn.`,
  followDoneBudget: 'Xong. Chúng tôi sẽ gửi email khi có nhà trong ngân sách được rao bán ở đây.',
  yourEmail: 'Email của bạn',
  followButton: 'Theo dõi',
};

export const WORDS: Record<Lang, Words> = { en: EN, zh: ZH, ko: KO, es: ES, vi: VI };
