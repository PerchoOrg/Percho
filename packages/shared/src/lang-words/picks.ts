/**
 * An agent's Community Picks as its client reads it on the web (phase1134):
 * what the server words — the standard letter, the conditions, why a place is
 * there. The web page's own buttons are in `apps/web/app/p/[code]/words.ts`;
 * the app's screen of the same page says them here, alike (a test holds them to
 * it: `apps/web/app/p/[code]/words.test.ts`).
 *
 * The letter is the one the app drafts (`letterTitle`, `letterNote` in
 * `../picks.ts`); a word of the agent's own is not in here and stays as they
 * wrote it.
 */
import type { Said } from '../lang-tx';

export const PICKS: Readonly<Record<string, Said>> = {
  // The letter
  "{x}, {n} communities I'd love to show you": ['{x}，想带你看看这 {n} 个小区', '{x}님, 보여드리고 싶은 커뮤니티 {n}곳', '{x}, {n} comunidades que me encantaría mostrarte', '{x}, {n} khu dân cư tôi rất muốn giới thiệu với bạn'],
  "{x}, a community I'd love to show you": ['{x}，想带你看看这个小区', '{x}님, 보여드리고 싶은 커뮤니티가 있어요', '{x}, una comunidad que me encantaría mostrarte', '{x}, một khu dân cư tôi rất muốn giới thiệu với bạn'],
  "{x}, {n} cities I'd love to show you": ['{x}，想带你看看这 {n} 个城市', '{x}님, 보여드리고 싶은 도시 {n}곳', '{x}, {n} ciudades que me encantaría mostrarte', '{x}, {n} thành phố tôi rất muốn giới thiệu với bạn'],
  "{x}, a city I'd love to show you": ['{x}，想带你看看这个城市', '{x}님, 보여드리고 싶은 도시가 있어요', '{x}, una ciudad que me encantaría mostrarte', '{x}, một thành phố tôi rất muốn giới thiệu với bạn'],
  "{x}, {n} places I'd love to show you": ['{x}，想带你看看这 {n} 个地方', '{x}님, 보여드리고 싶은 곳 {n}곳', '{x}, {n} lugares que me encantaría mostrarte', '{x}, {n} nơi tôi rất muốn giới thiệu với bạn'],
  "{n} communities I'd love to show you": ['想带你看看这 {n} 个小区', '보여드리고 싶은 커뮤니티 {n}곳', '{n} comunidades que me encantaría mostrarte', '{n} khu dân cư tôi rất muốn giới thiệu với bạn'],
  "A community I'd love to show you": ['想带你看看这个小区', '보여드리고 싶은 커뮤니티가 있어요', 'Una comunidad que me encantaría mostrarte', 'Một khu dân cư tôi rất muốn giới thiệu với bạn'],
  "{n} cities I'd love to show you": ['想带你看看这 {n} 个城市', '보여드리고 싶은 도시 {n}곳', '{n} ciudades que me encantaría mostrarte', '{n} thành phố tôi rất muốn giới thiệu với bạn'],
  "A city I'd love to show you": ['想带你看看这个城市', '보여드리고 싶은 도시가 있어요', 'Una ciudad que me encantaría mostrarte', 'Một thành phố tôi rất muốn giới thiệu với bạn'],
  "{n} places I'd love to show you": ['想带你看看这 {n} 个地方', '보여드리고 싶은 곳 {n}곳', '{n} lugares que me encantaría mostrarte', '{n} nơi tôi rất muốn giới thiệu với bạn'],
  'Hi {x},': ['{x}，你好：', '{x}님, 안녕하세요.', 'Hola, {x}:', 'Chào {x},'],
  'Hi,': ['你好：', '안녕하세요.', 'Hola:', 'Chào bạn,'],
  "I picked these with you in mind. Watch the tours when you have a few minutes, tap ♥ on the ones you like, and we can talk about which to see in person.": [
    '这些是我想着你的情况挑的。有空的时候看看视频，喜欢的点一下 ♥，之后我们再聊去实地看哪几个。',
    '잘 맞으실 것 같은 곳으로 골라 봤어요. 시간 나실 때 영상을 보시고 마음에 드는 곳에 ♥를 눌러 주세요. 직접 가 볼 곳은 그다음에 함께 이야기해요.',
    'Elegí esto pensando en ti. Mira los videos cuando tengas unos minutos, toca ♥ en lo que te guste y luego hablamos de qué ver en persona.',
    'Tôi chọn những nơi này vì nghĩ đến bạn. Khi nào có vài phút, bạn xem video nhé. Chạm ♥ ở những nơi bạn thích, rồi mình cùng bàn xem nên đến tận nơi xem chỗ nào.',
  ],
  // The letter until phase1643: lists sent with it are still read.
  "I went through these myself with what you told me in mind, and left a line under each one on why I picked it. Watch the tours when you have ten minutes, tap ♥ on the ones you'd like to see in person, and I'll set up the visits.": [
    '这些我都按你说的情况一个个看过，每个下面都写了一句为什么选它。有十分钟的时候看看视频，想去实地看的点一下 ♥，我来安排。',
    '말씀해 주신 내용을 생각하며 하나하나 직접 살펴봤고, 고른 이유를 아래에 한 줄씩 남겼어요. 10분쯤 여유가 있을 때 영상을 보시고, 직접 가 보고 싶은 곳에 ♥를 눌러 주세요. 방문은 제가 잡아 드릴게요.',
    'Revisé cada una pensando en lo que me contaste y te dejé una línea con el porqué. Mira los videos cuando tengas diez minutos, toca ♥ en las que quieras ver en persona y yo organizo las visitas.',
    'Tôi đã tự xem từng nơi dựa trên những gì bạn chia sẻ và viết một dòng về lý do tôi chọn. Khi nào có mười phút, bạn xem video nhé. Chạm ♥ ở những nơi bạn muốn đến xem tận mắt, tôi sẽ sắp xếp lịch.',
  ],

  // The link's card in a chat
  '{n} community video tours from {x}': ['{x} 发来的 {n} 个小区视频', '{x}님이 보낸 커뮤니티 영상 {n}편', '{n} videos de comunidades de {x}', '{n} video khu dân cư từ {x}'],
  '{n} community video tour from {x}': ['{x} 发来的 {n} 个小区视频', '{x}님이 보낸 커뮤니티 영상 {n}편', '{n} video de una comunidad, de {x}', '{n} video khu dân cư từ {x}'],

  // What was asked for
  '{n}+ bedrooms': ['{n} 间卧室以上', '침실 {n}개 이상', '{n}+ habitaciones', 'Từ {n} phòng ngủ'],
  '{n}+ sq ft': ['{n} 平方尺以上', '{n} sqft 이상', '{n}+ pies²', 'Từ {n} sqft'],
  '{x1} or {x2} High': ['{x1} 或 {x2} 高中', '{x1} 또는 {x2} 고등학교', '{x1} o {x2} High', 'Trường cấp ba {x1} hoặc {x2}'],
  '{x1} or {x2} Middle': ['{x1} 或 {x2} 初中', '{x1} 또는 {x2} 중학교', '{x1} o {x2} Middle', 'Trường cấp hai {x1} hoặc {x2}'],
  '{w1} or {w2}': ['{w1}或{w2}', '{w1} 또는 {w2}', '{w1} o {w2}', '{w1} hoặc {w2}'],
  'Built {y} or later': ['{y} 年以后建', '{y}년 이후 준공', 'Construida en {y} o después', 'Xây từ {y}'],
  'Built {y} or later preferred': ['最好是 {y} 年以后建的', '{y}년 이후 준공 선호', 'De preferencia, de {y} o después', 'Ưu tiên xây từ {y}'],
  'Built since {y}': ['{y} 年以后建', '{y}년 이후 준공', 'Construida desde {y}', 'Xây từ {y}'],
  'Within {n} min of {x}': ['离 {x} {n} 分钟以内', '{x}에서 {n}분 이내', 'A menos de {n} min de {x}', 'Cách {x} dưới {n} phút'],
  'One level preferred': ['最好是单层', '단층 선호', 'De preferencia, de un piso', 'Ưu tiên nhà một tầng'],
  'No HOA preferred': ['最好没有 HOA', 'HOA 없는 곳 선호', 'De preferencia, sin HOA', 'Ưu tiên không có HOA'],
  '1/4 acre lots or larger': ['地块 1/4 英亩以上', '대지 1/4에이커 이상', 'Lotes de 1/4 de acre o más', 'Lô đất từ 1/4 mẫu Anh'],
  '1/3 acre lots or larger': ['地块 1/3 英亩以上', '대지 1/3에이커 이상', 'Lotes de 1/3 de acre o más', 'Lô đất từ 1/3 mẫu Anh'],
  '1/2 acre lots or larger': ['地块 1/2 英亩以上', '대지 1/2에이커 이상', 'Lotes de 1/2 acre o más', 'Lô đất từ 1/2 mẫu Anh'],
  '1 acre lots or larger': ['地块 1 英亩以上', '대지 1에이커 이상', 'Lotes de 1 acre o más', 'Lô đất từ 1 mẫu Anh'],
  'HOA at most {n} a month': ['HOA 每月不超过 {n}', 'HOA 월 {n} 이하', 'HOA de hasta {n} al mes', 'HOA tối đa {n}/tháng'],
  '{w} schools or better': ['学校评级{w}及以上', '학교 등급 {w} 이상', 'Escuelas: {w} o mejor', 'Trường: {w} trở lên'],
  '{n} min or less to a highway': ['到高速 {n} 分钟以内', '고속도로까지 {n}분 이내', 'A {n} min o menos de una autopista', 'Đến cao tốc trong {n} phút'],
  '{n} min or less to {t} at rush hour': ['高峰期到 {t} {n} 分钟以内', '출퇴근 시간 {t}까지 {n}분 이내', 'A {n} min o menos de {t} en hora pico', 'Đến {t} trong {n} phút giờ cao điểm'],

  // Why a place is there
  'Built {y1}–{y2}': ['{y1}–{y2} 年建', '{y1}–{y2}년 준공', 'Construida entre {y1} y {y2}', 'Xây {y1}–{y2}'],
  '{n} homes that fit sold here in the past year': ['过去一年这里成交了 {n} 套符合条件的', '지난 1년간 조건에 맞는 집 {n}채 거래', '{n} casas que encajan se vendieron aquí en el último año', '{n} nhà phù hợp đã bán ở đây trong năm qua'],
  '{n} home that fits sold here in the past year': ['过去一年这里成交了 {n} 套符合条件的', '지난 1년간 조건에 맞는 집 {n}채 거래', '{n} casa que encaja se vendió aquí en el último año', '{n} nhà phù hợp đã bán ở đây trong năm qua'],
  '{n} one-level homes for sale or sold this year': ['今年在售或成交的单层房 {n} 套', '올해 매물이거나 거래된 단층 주택 {n}채', '{n} casas de un piso en venta o vendidas este año', '{n} nhà một tầng đang bán hoặc đã bán năm nay'],
  '{n} one-level home for sale or sold this year': ['今年在售或成交的单层房 {n} 套', '올해 매물이거나 거래된 단층 주택 {n}채', '{n} casa de un piso en venta o vendida este año', '{n} nhà một tầng đang bán hoặc đã bán năm nay'],
  '{n} homes with no HOA for sale or sold this year': ['今年在售或成交的无 HOA 房 {n} 套', '올해 매물이거나 거래된 HOA 없는 집 {n}채', '{n} casas sin HOA en venta o vendidas este año', '{n} nhà không HOA đang bán hoặc đã bán năm nay'],
  '{n} home with no HOA for sale or sold this year': ['今年在售或成交的无 HOA 房 {n} 套', '올해 매물이거나 거래된 HOA 없는 집 {n}채', '{n} casa sin HOA en venta o vendida este año', '{n} nhà không HOA đang bán hoặc đã bán năm nay'],
  'HOA about {n} a month': ['HOA 约 {n}/月', 'HOA 월 약 {n}', 'HOA de unos {n} al mes', 'HOA khoảng {n}/tháng'],

  // A home's marks
  'One level': ['单层', '단층', 'Un piso', 'Một tầng'],
  'No HOA': ['无 HOA', 'HOA 없음', 'Sin HOA', 'Không HOA'],
  'HOA {n}/mo': ['HOA {n}/月', 'HOA {n}/월', 'HOA {n}/mes', 'HOA {n}/tháng'],
  'New build': ['新房', '신축', 'Obra nueva', 'Nhà mới xây'],
  Updated: ['翻新', '리모델링', 'Renovada', 'Đã sửa mới'],
  NEW: ['新上', '신규', 'NUEVA', 'MỚI'],
  'built {y}': ['{y} 年建', '{y}년 준공', 'de {y}', 'xây {y}'],
  'Price on request': ['价格面议', '가격 문의', 'Precio a consultar', 'Liên hệ để biết giá'],

  // The page's buttons, on the app's screen of it
  Text: ['短信', '문자', 'Mensaje', 'Nhắn tin'],
  Call: ['电话', '전화', 'Llamar', 'Gọi'],
  'This list was closed by {x}.': ['{x} 已经关闭了这份列表。', '{x}님이 이 목록을 닫았어요.', '{x} cerró esta lista.', '{x} đã đóng danh sách này.'],
  'See all {n} on a map': ['在地图上看全部 {n} 个', '지도에서 {n}곳 모두 보기', 'Ver los {n} en el mapa', 'Xem cả {n} nơi trên bản đồ'],
  'Explore this neighborhood': ['看看这个小区', '이 커뮤니티 둘러보기', 'Explorar esta comunidad', 'Khám phá khu dân cư này'],
  'Explore this city': ['看看这个城市', '이 도시 둘러보기', 'Explorar esta ciudad', 'Khám phá thành phố này'],
  '{n} homes for sale that fit': ['{n} 套符合条件的在售房', '조건에 맞는 매물 {n}개', '{n} casas en venta que encajan', '{n} nhà đang bán phù hợp'],
  '{n} home for sale that fits': ['{n} 套符合条件的在售房', '조건에 맞는 매물 {n}개', '{n} casa en venta que encaja', '{n} nhà đang bán phù hợp'],
  '{n1} for sale that fit · {n2} new': ['{n1} 套符合条件的在售房 · {n2} 套新上', '조건에 맞는 매물 {n1}개 · 신규 {n2}개', '{n1} en venta que encajan · {n2} nuevas', '{n1} nhà đang bán phù hợp · {n2} mới đăng'],
  '{n} homes for sale in your budget': ['{n} 套预算内的在售房', '예산에 맞는 매물 {n}개', '{n} casas en venta en tu presupuesto', '{n} nhà đang bán trong ngân sách'],
  '{n} home for sale in your budget': ['{n} 套预算内的在售房', '예산에 맞는 매물 {n}개', '{n} casa en venta en tu presupuesto', '{n} nhà đang bán trong ngân sách'],
  '{n1} for sale in your budget · {n2} new': ['{n1} 套预算内的在售房 · {n2} 套新上', '예산에 맞는 매물 {n1}개 · 신규 {n2}개', '{n1} en venta en tu presupuesto · {n2} nuevas', '{n1} nhà đang bán trong ngân sách · {n2} mới đăng'],
  '{n1} for sale · {n2} new': ['{n1} 套在售 · {n2} 套新上', '매물 {n1}개 · 신규 {n2}개', '{n1} en venta · {n2} nuevas', '{n1} nhà đang bán · {n2} mới'],
  'No homes for sale right now': ['目前没有在售房', '지금은 매물이 없어요', 'Por ahora no hay casas en venta', 'Hiện chưa có nhà đang bán'],
  'No homes for sale that fit right now': ['目前没有符合条件的在售房', '지금은 조건에 맞는 매물이 없어요', 'Por ahora no hay casas en venta que encajen', 'Hiện chưa có nhà đang bán phù hợp'],
  'No homes for sale in your budget right now': ['目前没有预算内的在售房', '지금은 예산에 맞는 매물이 없어요', 'Por ahora no hay casas en venta en tu presupuesto', 'Hiện chưa có nhà đang bán trong ngân sách của bạn'],
  '{n} more for sale here outside your search': ['这里还有 {n} 套在售，不在你的条件内', '조건 밖의 매물이 {n}개 더 있어요', '{n} más en venta aquí, fuera de tu búsqueda', 'Còn {n} nhà đang bán ở đây ngoài tiêu chí của bạn'],
  '{n} more for sale here outside your budget': ['这里还有 {n} 套在售，不在你的预算内', '예산 밖의 매물이 {n}개 더 있어요', '{n} más en venta aquí, fuera de tu presupuesto', 'Còn {n} nhà đang bán ở đây ngoài ngân sách của bạn'],
  Like: ['喜欢', '좋아요', 'Me gusta', 'Thích'],
  Maybe: ['再看看', '고민 중', 'Quizás', 'Có thể'],
  'Not for us': ['不合适', '안 맞아요', 'Descartar', 'Không hợp'],
  Note: ['留言', '메모', 'Nota', 'Ghi chú'],
  'Edit note': ['改留言', '메모 수정', 'Editar nota', 'Sửa ghi chú'],
  'Save note': ['保存留言', '메모 저장', 'Guardar nota', 'Lưu ghi chú'],
  'A note about {x}': ['关于 {x} 的留言', '{x}에 대한 메모', 'Una nota sobre {x}', 'Ghi chú về {x}'],
  'Too far': ['太远', '너무 멀어요', 'Muy lejos', 'Quá xa'],
  'Homes too old': ['房子太旧', '집이 오래됐어요', 'Casas muy viejas', 'Nhà quá cũ'],
  'Over budget': ['超预算', '예산 초과', 'Fuera de presupuesto', 'Vượt ngân sách'],
  'Not our style': ['不是我们喜欢的风格', '스타일이 안 맞아요', 'No es nuestro estilo', 'Không hợp phong cách'],
  'Something else': ['其他原因', '다른 이유', 'Otra razón', 'Lý do khác'],
  'Your shortlist': ['你的选择', '내가 고른 곳', 'Tu selección', 'Danh sách của bạn'],
  'Tap Like, Maybe or Not for us on the communities above, then send them to {x}.': [
    '在上面的小区点「喜欢」「再看看」或「不合适」，再发给 {x}。',
    '위 커뮤니티에서 ‘좋아요’, ‘고민 중’, ‘안 맞아요’를 누른 뒤 {x}님에게 보내세요.',
    'Toca Me gusta, Quizás o Descartar en las comunidades de arriba y envíaselas a {x}.',
    'Chạm Thích, Có thể hoặc Không hợp ở các khu phía trên, rồi gửi cho {x}.',
  ],
  '{n1} liked · {n2} maybe · {n3} not for us': ['{n1} 个喜欢 · {n2} 个再看看 · {n3} 个不合适', '좋아요 {n1} · 고민 중 {n2} · 안 맞아요 {n3}', '{n1} me gusta · {n2} quizás · {n3} descartadas', '{n1} thích · {n2} có thể · {n3} không hợp'],
  'Sent to {x}': ['已发给 {x}', '{x}님에게 보냈어요', 'Enviado a {x}', 'Đã gửi cho {x}'],
  'Send my shortlist to {x}': ['把我的选择发给 {x}', '{x}님에게 내가 고른 곳 보내기', 'Enviar mi selección a {x}', 'Gửi danh sách của tôi cho {x}'],
  'Send my changes to {x}': ['把改动发给 {x}', '{x}님에게 바뀐 내용 보내기', 'Enviar mis cambios a {x}', 'Gửi thay đổi cho {x}'],
  "That didn't go through. Please try again.": ['没有发出去，请再试一次。', '보내지 못했어요. 다시 시도해 주세요.', 'No se pudo enviar. Inténtalo de nuevo.', 'Chưa gửi được. Vui lòng thử lại.'],
  // Who is answering (phase1636)
  "Who's looking?": ['你是哪一位？', '누구신가요?', '¿Quién está mirando?', 'Bạn là ai?'],
  'Say who you are, so everyone on this list knows who picked what.': ['说一下你是谁，大家就知道哪些是谁选的。', '이름을 알려 주시면 누가 무엇을 골랐는지 모두 알 수 있어요.', 'Di quién eres, para que todos en esta lista sepan quién eligió qué.', 'Cho biết bạn là ai, để mọi người trong danh sách này biết ai đã chọn gì.'],
  'Are you {x}?': ['你是 {x} 吗？', '{x}님이신가요?', '¿Eres {x}?', 'Bạn là {x}?'],
  "Yes, I'm {x}": ['是，我是 {x}', '네, {x}입니다', 'Sí, soy {x}', 'Đúng, tôi là {x}'],
  '{x} has opened this list before. Are you {x} on another device?': ['{x} 之前打开过这份列表。你是 {x}，换了一台设备吗？', '{x}님이 이 목록을 연 적이 있어요. 다른 기기에서 여신 {x}님이신가요?', '{x} ya abrió esta lista. ¿Eres {x} en otro dispositivo?', '{x} đã mở danh sách này trước đây. Bạn là {x} trên một thiết bị khác?'],
  No: ['不是', '아니요', 'No', 'Không'],
  'Someone else': ['我是别人', '다른 사람이에요', 'Otra persona', 'Người khác'],
  'Just looking': ['先看看', '그냥 둘러보기', 'Solo estoy mirando', 'Chỉ xem thôi'],
  'Not now': ['以后再说', '나중에', 'Ahora no', 'Để sau'],
  // What the others on the link said
  'Everyone with this link sees what the others pick and write.': ['打开这个链接的人，都能看到彼此的选择和留言。', '이 링크를 연 사람은 서로의 선택과 메모를 볼 수 있어요.', 'Todos los que tienen este enlace ven lo que eligen y escriben los demás.', 'Mọi người có liên kết này đều thấy lựa chọn và ghi chú của nhau.'],
  Someone: ['有人', '누군가', 'Alguien', 'Ai đó'],
  "You're answering as {x}.": ['你现在是以 {x} 的身份在选。', '{x}님으로 답하고 있어요.', 'Estás respondiendo como {x}.', 'Bạn đang trả lời với tên {x}.'],
  'Not you?': ['不是你？', '본인이 아닌가요?', '¿No eres tú?', 'Không phải bạn?'],
  'That name is connected to another account.': ['这个名字已经连着另一个账号了。', '이 이름은 다른 계정과 연결되어 있어요.', 'Ese nombre está conectado a otra cuenta.', 'Tên này đã kết nối với một tài khoản khác.'],
  'Your name, so {x} knows who this is': ['你的名字，好让 {x} 知道是谁', '{x}님이 알아볼 수 있게 이름을 적어 주세요', 'Tu nombre, para que {x} sepa quién eres', 'Tên của bạn, để {x} biết bạn là ai'],
  // A list on a phone with no account, and the account that keeps it (phase1643)
  'Keep this list and hear back from {x}': ['保留这份列表，收到 {x} 的回复', '이 목록을 저장하고 {x}님의 답장을 받으세요', 'Guarda esta lista y recibe la respuesta de {x}', 'Giữ danh sách này và nhận trả lời của {x}'],
  'It stays in your Messages, with what you liked, on any phone.': ['它会留在你的「消息」里，你喜欢的也在，换手机也不丢。', '마음에 든 곳과 함께 메시지에 남아요. 휴대폰을 바꿔도 그대로예요.', 'Se queda en tus Mensajes, con lo que te gustó, en cualquier teléfono.', 'Danh sách ở trong Tin nhắn của bạn, cùng những nơi bạn thích, trên mọi điện thoại.'],
  'Kept in your account. See it in Messages ›': ['已经保存到你的账号。去「消息」里看 ›', '내 계정에 저장했어요. 메시지에서 보기 ›', 'Guardada en tu cuenta. Mírala en Mensajes ›', 'Đã lưu vào tài khoản. Xem trong Tin nhắn ›'],
  'On this phone only': ['只在这台手机上', '이 휴대폰에만 있어요', 'Solo en este teléfono', 'Chỉ có trên điện thoại này'],
  'Sign in to keep it and hear back from {x}.': ['登录后不会丢，也能收到 {x} 的回复。', '로그인하면 목록이 저장되고 {x}님의 답장을 받을 수 있어요.', 'Inicia sesión para guardarla y recibir la respuesta de {x}.', 'Đăng nhập để giữ danh sách và nhận trả lời của {x}.'],
  'Sign in to keep them and hear back.': ['登录后不会丢，也能收到回复。', '로그인하면 목록이 저장되고 답장을 받을 수 있어요.', 'Inicia sesión para guardarlas y recibir respuesta.', 'Đăng nhập để giữ các danh sách và nhận trả lời.'],
  "From {x}'s list": ['来自 {x} 的列表', '{x}님의 목록에서', 'De la lista de {x}', 'Từ danh sách của {x}'],
  "Keep {x1}'s list, and hear when {x2} writes.": ['保留 {x1} 的列表，{x2} 一发消息你就知道。', '{x1}님의 목록을 저장하고, {x2}님이 메시지를 보내면 알림을 받으세요.', 'Guarda la lista de {x1} y entérate cuando {x2} te escriba.', 'Giữ danh sách của {x1} và biết ngay khi {x2} nhắn tin.'],
  'The name {x} knows you by': ['{x} 就是这样称呼你的', '{x}님이 알고 있는 이름', 'El nombre con el que {x} te conoce', 'Tên mà {x} gọi bạn'],
  Change: ['修改', '변경', 'Cambiar', 'Đổi'],
  // What the agent wrote before they had an account
  'A message for {x}': ['给 {x} 的消息', '{x}님에게 온 메시지', 'Un mensaje para {x}', 'Tin nhắn cho {x}'],
  "Couldn't open these picks.": ['这份清单没打开。', '목록을 열지 못했어요.', 'No se pudo abrir esta lista.', 'Không mở được danh sách này.'],
};
