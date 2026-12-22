/**
 * An agent's Community Picks as its client reads it on the web (phase1134):
 * what the server words — the standard letter, the conditions, why a place is
 * there. The page's own buttons are in `apps/web/app/p/[code]/words.ts`.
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
  'Hi {x},': ['{x}，你好：', '{x}님, 안녕하세요.', 'Hola, {x}:', 'Chào {x},'],
  'Hi,': ['你好：', '안녕하세요.', 'Hola:', 'Chào bạn,'],
  "I went through these myself with what you told me in mind, and left a line under each one on why I picked it. Watch the tours when you have ten minutes, tap ♥ on the ones you'd like to see in person, and I'll set up the visits.": [
    '这些我都按你说的情况一个个看过，每个下面都写了一句为什么选它。有十分钟的时候看看视频，想去实地看的点一下 ♥，我来安排。',
    '말씀해 주신 내용을 생각하며 하나하나 직접 살펴봤고, 고른 이유를 아래에 한 줄씩 남겼어요. 10분쯤 여유가 있을 때 영상을 보시고, 직접 가 보고 싶은 곳에 ♥를 눌러 주세요. 방문은 제가 잡아 드릴게요.',
    'Revisé cada una pensando en lo que me contaste y te dejé una línea con el porqué. Mira los videos cuando tengas diez minutos, toca ♥ en las que quieras ver en persona y yo organizo las visitas.',
    'Tôi đã tự xem từng nơi dựa trên những gì bạn chia sẻ và viết một dòng về lý do tôi chọn. Khi nào có mười phút, bạn xem video nhé. Chạm ♥ ở những nơi bạn muốn đến xem tận mắt, tôi sẽ sắp xếp lịch.',
  ],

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
};
